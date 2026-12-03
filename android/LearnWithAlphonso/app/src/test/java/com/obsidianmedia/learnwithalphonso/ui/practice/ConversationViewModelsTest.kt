package com.obsidianmedia.learnwithalphonso.ui.practice

import com.obsidianmedia.learnwithalphonso.FakeServer
import com.obsidianmedia.learnwithalphonso.FakeServer.Companion.json
import com.obsidianmedia.learnwithalphonso.MainDispatcherRule
import com.obsidianmedia.learnwithalphonso.awaitTrue
import com.obsidianmedia.learnwithalphonso.core.avatar.ReplyVerdict
import com.obsidianmedia.learnwithalphonso.core.content.Course
import com.obsidianmedia.learnwithalphonso.core.logic.AiReplyReporting
import com.obsidianmedia.learnwithalphonso.core.logic.RecorderPort
import com.obsidianmedia.learnwithalphonso.core.net.AiConversationClient
import com.obsidianmedia.learnwithalphonso.core.net.ApiHttp
import com.obsidianmedia.learnwithalphonso.testContent
import com.obsidianmedia.learnwithalphonso.ui.lesson.SpeakQuestionViewModel
import io.ktor.client.engine.mock.respond
import io.ktor.http.HttpStatusCode
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.async
import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test

/** A recorder that "captures" a fixed number of bytes instantly. */
class InstantRecorder(private val bytes: Int = 8_000) : RecorderPort {
    var cancelled = 0
    override fun start() {}
    override fun remainingMillisToMinimumDuration(): Long? = null
    override fun elapsedMillis(): Long? = 500
    override suspend fun stop(): ByteArray? = ByteArray(bytes)
    override fun cancelIfRecording() { cancelled++ }
}

class ConversationViewModelsTest {
    @get:Rule val main = MainDispatcherRule()

    private fun server(transcript: String = "I would like a coffee", chatError: Boolean = false, verdict: String? = null) = FakeServer { req ->
        when {
            req.path.endsWith("/api/stt") -> json("""{"text":"$transcript","confidence":0.9}""")
            req.path.endsWith("/api/chat") -> if (chatError) json("""{"error":"quota-exceeded","resetsAt":null,"message":"AI quota reached for today"}""", HttpStatusCode.TooManyRequests) else json(if (verdict == null) """{"content":"Certainly, what size?"}""" else """{"content":"Certainly, what size?","verdict":"$verdict"}""")
            req.path.endsWith("/api/tts") -> respond(byteArrayOf(1, 2, 3), HttpStatusCode.OK)
            req.path.endsWith("/api/analyze-weaknesses") -> json("""{"weaknessesDetected":1}""")
            req.query["select"] == "cefr_level" -> json("""[{"cefr_level":"B1"}]""")
            else -> json("[]")
        }
    }

    private fun ai(s: FakeServer) = AiConversationClient(ApiHttp("https://api.example", { "tok" }, s.engine))
    private val played = ArrayList<Int>()
    private val player = ReplyPlayer { b -> played.add(b.size); true }

    private fun scenarioVm(s: FakeServer) = ScenarioConversationViewModel(testContent.scenarios.first(), InstantRecorder(), { true }, ai(s), s.progressClient, player)

    @Test
    fun `a turn transcribes, chats with the scenario prompt and level, speaks the reply and plays it`() = runBlocking {
        val s = server()
        val v = scenarioVm(s)
        awaitTrue("level") { v.state.value.cefrLevel == "B1" }
        assertEquals(1, v.state.value.turns.size)
        v.pressBegan(); v.pressEnded()
        awaitTrue("reply") { v.state.value.turns.size == 3 && v.state.value.phase == ConversationPhase.IDLE }
        assertEquals(listOf("assistant", "user", "assistant"), v.state.value.turns.map { it.role })
        assertEquals("I would like a coffee", v.state.value.turns[1].content)
        assertEquals(0.9, v.state.value.confidenceByTurn[1]!!, 1e-9)
        val chat = s.seen.first { it.path.endsWith("/api/chat") }
        assertTrue(chat.body.contains(""""systemPrompt":"${v.scenario.systemPrompt.take(20)}"""))
        assertTrue(chat.body.contains(""""cefrLevel":"B1""""))
        assertEquals(listOf(3), played)
        assertNull(v.state.value.error)
    }

    @Test
    fun `the reply's verdict reaches the state once per reply, and an older server reads as none`() = runBlocking {
        val withVerdict = scenarioVm(server(verdict = "corrected"))
        withVerdict.pressBegan(); withVerdict.pressEnded()
        awaitTrue("reply") { withVerdict.state.value.turns.size == 3 && withVerdict.state.value.phase == ConversationPhase.IDLE }
        assertEquals(1, withVerdict.state.value.verdictSerial)
        assertEquals(ReplyVerdict.CORRECTED, withVerdict.state.value.verdict)
        assertEquals("the text carries no tag", "Certainly, what size?", withVerdict.state.value.turns.last().content)

        val older = scenarioVm(server())
        older.pressBegan(); older.pressEnded()
        awaitTrue("reply") { older.state.value.turns.size == 3 && older.state.value.phase == ConversationPhase.IDLE }
        assertEquals(1, older.state.value.verdictSerial)
        assertEquals(ReplyVerdict.NONE, older.state.value.verdict)
    }

    @Test
    fun `a French conversation uses the French scenario and speaks, hears and levels in French`() = runBlocking {
        val s = server(transcript = "Je voudrais un cafe")
        val scenario = testContent.scenarios(Course.FRENCH).first()
        val v = ScenarioConversationViewModel(scenario, InstantRecorder(), { true }, ai(s), s.progressClient, player, Course.FRENCH)
        awaitTrue("level") { v.state.value.cefrLevel == "B1" }
        assertEquals(scenario.opener, v.state.value.turns.single().content)
        assertTrue("the level is the French course's", s.seen.any { it.query["select"] == "cefr_level" && it.query["language"] == "eq.fr" })
        v.pressBegan(); v.pressEnded()
        awaitTrue("reply") { v.state.value.turns.size == 3 && v.state.value.phase == ConversationPhase.IDLE }
        val chat = s.seen.first { it.path.endsWith("/api/chat") }
        assertTrue(chat.body.contains(""""systemPrompt":"${scenario.systemPrompt.take(20)}"""))
        assertTrue(chat.body.contains(""""course":"fr""""))
        assertTrue(s.seen.first { it.path.endsWith("/api/tts") }.body.contains(""""course":"fr""""))
        assertTrue("speech is transcribed as French", Regex("(?s)name=\"?course\"?.{0,80}?\r?\n\r?\nfr").containsMatchIn(s.seen.first { it.path.endsWith("/api/stt") }.body))
    }

    @Test
    fun `a French campaign follows the same rule`() = runBlocking {
        val s = server()
        val campaign = testContent.campaigns(Course.FRENCH).first()
        val v = CampaignConversationViewModel(campaign, InstantRecorder(), { true }, ai(s), s.progressClient, player, Course.FRENCH)
        assertEquals(campaign.scenes[0].opener, v.state.value.turns.single().content)
        v.pressBegan(); v.pressEnded()
        awaitTrue("reply") { v.state.value.turns.size == 3 && v.state.value.phase == ConversationPhase.IDLE }
        val chat = s.seen.first { it.path.endsWith("/api/chat") }
        assertTrue(chat.body.contains(campaign.premise.take(15)))
        assertTrue(chat.body.contains(""""course":"fr""""))
    }

    @Test
    fun `a quota error from chat shows the quota copy, never the raw server text`() = runBlocking {
        val v = scenarioVm(server(chatError = true))
        v.pressBegan(); v.pressEnded()
        awaitTrue("error") { v.state.value.error != null }
        assertEquals("You've reached today's AI practice limit. Try again tomorrow.", v.state.value.error)
        // The refused turn is not part of the conversation: only the opener is left.
        assertEquals(listOf("assistant"), v.state.value.turns.map { it.role })
        assertTrue(v.state.value.confidenceByTurn.isEmpty())
    }

    @Test
    fun `a turn that failed is dropped, so the retry never sends two learner messages in a row`() = runBlocking {
        val chats = java.util.concurrent.atomic.AtomicInteger()
        val s = FakeServer { req ->
            when {
                req.path.endsWith("/api/stt") -> json("""{"text":"I would like a coffee","confidence":0.9}""")
                req.path.endsWith("/api/chat") ->
                    if (chats.getAndIncrement() == 0) json("""{"error":"retry"}""", HttpStatusCode.ServiceUnavailable) else json("""{"content":"Certainly, what size?"}""")
                req.path.endsWith("/api/tts") -> respond(byteArrayOf(1, 2, 3), HttpStatusCode.OK)
                req.query["select"] == "cefr_level" -> json("""[{"cefr_level":"B1"}]""")
                else -> json("[]")
            }
        }
        val v = scenarioVm(s)
        awaitTrue("level") { v.state.value.cefrLevel == "B1" }
        v.pressBegan(); v.pressEnded()
        awaitTrue("the first turn failed") { v.state.value.error != null }
        assertEquals(listOf("assistant"), v.state.value.turns.map { it.role })
        v.pressBegan(); v.pressEnded()
        awaitTrue("the second turn was answered") { v.state.value.turns.size == 3 && v.state.value.phase == ConversationPhase.IDLE }
        val bodies = s.seen.filter { it.path.endsWith("/api/chat") }.map { Json.parseToJsonElement(it.body).jsonObject }
        assertEquals(2, bodies.size)
        bodies.forEach { b ->
            val roles = b.getValue("messages").jsonArray.map { it.jsonObject.getValue("role").jsonPrimitive.content }
            assertEquals("no two learner messages in a row: $roles", roles.zipWithNext().count { it.first == "user" && it.second == "user" }, 0)
            assertEquals(listOf("assistant", "user"), roles)
        }
    }

    @Test
    fun `clearing analyses only once and only after four turns, while a compose leave only cancels`() = runBlocking {
        val short = server()
        val v = scenarioVm(short)
        v.onCleared()
        Thread.sleep(200)
        assertFalse(short.seen.any { it.path.endsWith("analyze-weaknesses") })
        val long = server()
        val v2 = scenarioVm(long)
        repeat(2) { v2.pressBegan(); v2.pressEnded(); awaitTrue("turn") { v2.state.value.phase == ConversationPhase.IDLE && v2.state.value.turns.size == 1 + 2 * (it + 1) } }
        v2.onLeave() // a rotation: nothing analysed, the transcript survives
        Thread.sleep(100)
        assertEquals(0, long.seen.count { it.path.endsWith("analyze-weaknesses") })
        assertEquals(5, v2.state.value.turns.size)
        v2.onCleared(); v2.onCleared()
        awaitTrue("analysed") { long.seen.count { it.path.endsWith("analyze-weaknesses") } == 1 }
        Thread.sleep(200)
        assertEquals(1, long.seen.count { it.path.endsWith("analyze-weaknesses") })
    }

    @Test
    fun `campaign continue is gated per scene, restart keeps the opener, last scene finishes`() = runBlocking {
        val campaign = testContent.campaigns.first()
        val s = server()
        val v = CampaignConversationViewModel(campaign, InstantRecorder(), { true }, ai(s), s.progressClient, player)
        assertFalse(v.canContinue)
        v.continueToNextScene()
        assertEquals(0, v.campaignState.value.sceneIndex)
        repeat(campaign.scenes[0].minTurns) { i -> v.pressBegan(); v.pressEnded(); awaitTrue("turn $i") { v.state.value.phase == ConversationPhase.IDLE && v.state.value.turns.size == 1 + 2 * (i + 1) } }
        assertTrue(v.canContinue)
        val chat = s.seen.first { it.path.endsWith("/api/chat") }
        assertTrue(chat.body.contains(campaign.premise.take(15)))
        if (campaign.scenes.size > 1) {
            v.continueToNextScene()
            assertEquals(1, v.campaignState.value.sceneIndex)
            assertEquals(0, v.state.value.sceneOffset)
            assertEquals(campaign.scenes[1].opener, v.state.value.turns.last().content)
            assertFalse("new scene starts with zero user turns", v.canContinue)
            v.pressBegan(); v.pressEnded(); awaitTrue("scene 2 turn") { v.state.value.phase == ConversationPhase.IDLE && v.state.value.turns.size == v.campaignState.value.sceneAnchor + 3 }
            v.restartScene()
            assertEquals(campaign.scenes[1].opener, v.state.value.turns.last().content)
            assertEquals(v.campaignState.value.sceneAnchor + 1, v.state.value.turns.size)
        }
        while (!v.campaignState.value.finished) {
            val already = v.userTurnsInScene
            repeat(v.scene.minTurns - already) { i -> v.pressBegan(); v.pressEnded(); awaitTrue("fill $i") { v.state.value.phase == ConversationPhase.IDLE && v.userTurnsInScene == already + i + 1 } }
            assertTrue(v.canContinue)
            v.continueToNextScene()
        }
        assertTrue(v.campaignState.value.finished)
    }

    @Test
    fun `openers are tracked by position across scenes and a restart, so only model replies are reportable`() = runBlocking {
        val campaign = testContent.campaigns.first { it.scenes.size > 1 }
        val s = server()
        val v = CampaignConversationViewModel(campaign, InstantRecorder(), { true }, ai(s), s.progressClient, player)
        assertEquals(setOf(0), v.state.value.openerIndices)
        repeat(campaign.scenes[0].minTurns) { i -> v.pressBegan(); v.pressEnded(); awaitTrue("turn $i") { v.state.value.phase == ConversationPhase.IDLE && v.state.value.turns.size == 1 + 2 * (i + 1) } }
        val firstSceneReply = 1
        assertTrue(AiReplyReporting.isReportable("assistant", firstSceneReply, v.state.value.openerIndices))
        v.continueToNextScene()
        val secondOpener = v.state.value.turns.size - 1
        assertEquals(setOf(0, secondOpener), v.state.value.openerIndices)
        assertFalse(AiReplyReporting.isReportable("assistant", secondOpener, v.state.value.openerIndices))
        // A report records the scene the reply was made in, not the one the learner is on now.
        assertEquals(0, AiReplyReporting.sceneIndexOfTurn(firstSceneReply, v.state.value.openerIndices))
        assertEquals(1, AiReplyReporting.sceneIndexOfTurn(secondOpener, v.state.value.openerIndices))
        v.pressBegan(); v.pressEnded(); awaitTrue("scene 2 turn") { v.state.value.phase == ConversationPhase.IDLE && v.state.value.turns.size == secondOpener + 3 }
        assertEquals(1, AiReplyReporting.sceneIndexOfTurn(secondOpener + 2, v.state.value.openerIndices))
        v.restartScene()
        assertEquals(setOf(0, secondOpener), v.state.value.openerIndices)
        val scenario = ScenarioConversationViewModel(testContent.scenarios.first(), InstantRecorder(), { true }, ai(s), s.progressClient, player)
        assertEquals(setOf(0), scenario.state.value.openerIndices)
    }

    // Build 59: the call showed the scene's opening line and Alphonso never said it.

    private fun ttsTexts(s: FakeServer) = s.seen.filter { it.path.endsWith("/api/tts") }
        .map { Json.parseToJsonElement(it.body).jsonObject }

    @Test
    fun `the call start sends the scenario's opener to TTS in Alphonso's voice and plays it`() = runBlocking {
        val s = server()
        val scenario = testContent.scenarios.first()
        val v = ScenarioConversationViewModel(
            scenario, InstantRecorder(), { true }, ai(s), s.progressClient, player,
            alphonsoVoice = { "aura-2-thalia-en" }, openerCache = OpenerSpeechCache(),
        )
        assertEquals(scenario.opener, v.pendingOpener)
        v.speakOpener()
        awaitTrue("opener played") { played.isNotEmpty() && v.state.value.phase == ConversationPhase.IDLE }
        val tts = ttsTexts(s).single()
        assertEquals(scenario.opener, tts["text"]!!.jsonPrimitive.content)
        assertEquals("aura-2-thalia-en", tts["voice"]!!.jsonPrimitive.content)
        assertEquals(listOf(3), played)
        assertEquals("the opener adds no turn", 1, v.state.value.turns.size)
    }

    @Test
    fun `the opener is fetched once, and returning to the call replays it from the cache`() = runBlocking {
        val s = server()
        val cache = OpenerSpeechCache()
        val scenario = testContent.scenarios.first()
        repeat(2) { i ->
            val v = ScenarioConversationViewModel(scenario, InstantRecorder(), { true }, ai(s), s.progressClient, player, openerCache = cache)
            v.speakOpener()
            awaitTrue("opener $i") { played.size == i + 1 && v.state.value.phase == ConversationPhase.IDLE }
        }
        assertEquals(1, ttsTexts(s).size)
    }

    @Test
    fun `an answered opener is not said again, and holding to talk cuts the opener off`() = runBlocking {
        val s = server()
        val gate = CompletableDeferred<Unit>()
        var started = 0
        val slowPlayer = ReplyPlayer { started++; gate.await(); true }
        val v = ScenarioConversationViewModel(testContent.scenarios.first(), InstantRecorder(), { true }, ai(s), s.progressClient, slowPlayer, openerCache = OpenerSpeechCache())
        v.speakOpener()
        awaitTrue("opener speaking") { started == 1 && v.state.value.phase == ConversationPhase.SPEAKING }
        // The mic does not open by itself while he speaks; the learner's press interrupts him.
        v.pressBegan()
        assertEquals(ConversationPhase.IDLE, v.state.value.phase)
        v.pressEnded()
        gate.complete(Unit)
        awaitTrue("reply") { v.state.value.turns.size == 3 && v.state.value.phase == ConversationPhase.IDLE }
        assertNull(v.pendingOpener)
        val before = ttsTexts(s).size
        v.speakOpener()
        assertEquals(before, ttsTexts(s).size)
    }

    @Test
    fun `a campaign says each scene's opener`() = runBlocking {
        val s = server()
        val campaign = testContent.campaigns.first()
        val v = CampaignConversationViewModel(campaign, InstantRecorder(), { true }, ai(s), s.progressClient, player, openerCache = OpenerSpeechCache())
        v.speakOpener()
        awaitTrue("scene 1 opener") { ttsTexts(s).size == 1 && v.state.value.phase == ConversationPhase.IDLE }
        assertEquals(campaign.scenes[0].opener, ttsTexts(s)[0]["text"]!!.jsonPrimitive.content)
        repeat(campaign.scenes[0].minTurns) { i -> v.pressBegan(); v.pressEnded(); awaitTrue("turn $i") { v.state.value.phase == ConversationPhase.IDLE && v.state.value.turns.size == 1 + 2 * (i + 1) } }
        v.continueToNextScene()
        awaitTrue("scene 2 opener") { ttsTexts(s).any { it["text"]!!.jsonPrimitive.content == campaign.scenes[1].opener } }
    }

    @Test
    fun `speak question sets picked from a real transcript and never from silence`() = runBlocking {
        // Plan 3 Review Focus 2.
        var picked: String? = null
        val s = server(transcript = "she is a doctor")
        val v = SpeakQuestionViewModel(InstantRecorder(), { true }, ai(s), Course.ENGLISH, onPick = { picked = it })
        v.pressBegan(); v.pressEnded()
        awaitTrue("heard") { v.state.value.heard != null }
        assertEquals("she is a doctor", picked)
        val silent = SpeakQuestionViewModel(InstantRecorder(bytes = 10), { true }, ai(server()), Course.ENGLISH, onPick = { picked = it })
        picked = null
        silent.pressBegan(); silent.pressEnded()
        awaitTrue("empty") { silent.state.value.error != null }
        assertNull(picked)
        val denied = SpeakQuestionViewModel(InstantRecorder(), { false }, ai(server()), Course.ENGLISH, onPick = { })
        denied.pressBegan()
        awaitTrue("denied") { denied.state.value.micUnavailable }
    }
    @Test
    fun `hub continue opens its selected scene and every retry gets a fresh call id`() = runBlocking {
        val s = server()
        val campaign = testContent.campaigns.first()
        val v = CampaignConversationViewModel(campaign, InstantRecorder(), { true }, ai(s), s.progressClient, player, startScene = 1)
        v.chatMode = true
        assertEquals(1, v.campaignState.value.sceneIndex)
        assertEquals(1, v.state.value.sceneOffset)
        assertEquals(campaign.scenes[1].opener, v.state.value.turns.single().content)
        val original = v.callId
        v.sendText("I would like a coffee please")
        awaitTrue("typed reply") { v.state.value.turns.size == 3 && v.state.value.phase == ConversationPhase.IDLE }
        val body = Json.parseToJsonElement(s.seen.first { it.path.endsWith("/api/chat") }.body).jsonObject
        assertEquals(original, body["callId"]!!.jsonPrimitive.content)
        assertEquals("${campaign.premise}\n\n${campaign.scenes[1].systemPrompt}", body["systemPrompt"]!!.jsonPrimitive.content)
        assertFalse("typing never records or synthesises audio", s.seen.any { it.path.endsWith("/api/stt") || it.path.endsWith("/api/tts") })
        v.restartScene()
        assertTrue(original != v.callId)
        assertEquals(campaign.scenes[1].opener, v.state.value.turns.single().content)
    }

    @Test
    fun `finish displays server award and waits for an in-flight judged reply`() = runBlocking {
        val entered = CompletableDeferred<Unit>()
        val release = CompletableDeferred<Unit>()
        val s = FakeServer { req ->
            when {
                req.path.endsWith("/api/chat") -> {
                    entered.complete(Unit)
                    release.await()
                    json("""{"content":"A corrected reply","verdict":"corrected"}""")
                }
                req.path.endsWith("/api/practice") -> json("""{"kind":"scenario","itemKey":"coffee","stars":1,"bestBefore":3,"bestAfter":3,"replies":5,"rightReplies":5,"shortReplies":0,"englishReplies":0,"finishMinReplies":3}""")
                else -> json("[]")
            }
        }
        val v = scenarioVm(s)
        v.chatMode = true
        val id = v.callId
        v.sendText("My first reply")
        entered.await()
        val finish = kotlinx.coroutines.CoroutineScope(kotlinx.coroutines.currentCoroutineContext()).async { v.finishPractice() }
        kotlinx.coroutines.delay(30)
        assertFalse("no finish request before chat records its reply", s.seen.any { it.path.endsWith("/api/practice") })
        release.complete(Unit)
        assertEquals(1, finish.await()!!.displayedStars)
        assertEquals(1, v.result.value!!.stars)
        assertEquals("My first reply" to "A corrected reply", v.slip)
        assertEquals("""{"callId":"$id"}""", s.seen.single { it.path.endsWith("/api/practice") }.body)
        v.retryScenario()
        assertNull(v.result.value)
        assertTrue(id != v.callId)
    }

    @Test
    fun `hang-up cancels pending speech and repeated finish requests share one server result`() = runBlocking {
        val ttsEntered = CompletableDeferred<Unit>()
        val neverFinishTts = CompletableDeferred<Unit>()
        val s = FakeServer { req ->
            when {
                req.path.endsWith("/api/chat") -> json("""{"content":"Certainly","verdict":"correct"}""")
                req.path.endsWith("/api/tts") -> { ttsEntered.complete(Unit); neverFinishTts.await(); respond(byteArrayOf(1), HttpStatusCode.OK) }
                req.path.endsWith("/api/practice") -> json("""{"kind":"scenario","itemKey":"coffee","stars":1,"bestBefore":1,"bestAfter":1,"replies":3,"rightReplies":2,"shortReplies":0,"englishReplies":0,"finishMinReplies":3}""")
                else -> json("[]")
            }
        }
        val v = scenarioVm(s)
        v.sendText("I would like a coffee")
        ttsEntered.await()
        kotlinx.coroutines.withTimeout(3000) { assertEquals(1, v.finishPractice()!!.stars) }
        assertEquals(1, v.finishPractice()!!.stars)
        assertEquals(1, s.seen.count { it.path.endsWith("/api/practice") })
        assertTrue("no late reply audio on the result screen", played.isEmpty())
        awaitTrue("speech stopped") { v.state.value.phase == ConversationPhase.IDLE }
        v.retryScenario(speak = false)
        assertEquals(v.scenario.opener, v.state.value.turns.single().content)
    }


    @Test
    fun `a campaign scene's recap is sent that scene's turns only`() = runBlocking {
        val campaign = testContent.campaigns.first { it.scenes.size > 1 }
        val s = FakeServer { req ->
            when {
                req.path.endsWith("/api/chat") -> json("""{"content":"Certainly, what size?","verdict":"correct"}""")
                req.path.endsWith("/api/practice") -> json("""{"kind":"scene","itemKey":"x/y","stars":2,"bestBefore":0,"bestAfter":2,"replies":3,"rightReplies":3,"shortReplies":0,"englishReplies":0,"finishMinReplies":3}""")
                req.path.endsWith("/api/call-recap") -> json("""{"recap":null}""")
                else -> json("[]")
            }
        }
        val v = CampaignConversationViewModel(campaign, InstantRecorder(), { true }, ai(s), s.progressClient, player)
        v.chatMode = true
        repeat(campaign.scenes[0].minTurns) { i -> v.sendText("scene one reply $i"); awaitTrue("turn $i") { v.state.value.phase == ConversationPhase.IDLE && v.state.value.turns.size == 1 + 2 * (i + 1) } }
        v.continueToNextScene(speak = false)
        val anchor = v.state.value.turns.size
        repeat(3) { i -> v.sendText("scene two reply $i"); awaitTrue("two $i") { v.state.value.phase == ConversationPhase.IDLE && v.state.value.turns.size == anchor + 2 * (i + 1) } }
        v.finishPractice()
        awaitTrue("recap request") { s.seen.any { it.path.endsWith("/api/call-recap") } }
        val body = s.seen.first { it.path.endsWith("/api/call-recap") }.body
        assertTrue(body.contains("scene two reply 0"))
        assertFalse("the earlier scene must not be sent", body.contains("scene one reply"))
        assertTrue(body.contains(campaign.scenes[1].opener.take(20)))
    }
}
