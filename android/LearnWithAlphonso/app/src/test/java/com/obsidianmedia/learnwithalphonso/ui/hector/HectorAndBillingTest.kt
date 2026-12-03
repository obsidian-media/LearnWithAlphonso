package com.obsidianmedia.learnwithalphonso.ui.hector

import com.obsidianmedia.learnwithalphonso.core.net.AiErrorCopy
import android.app.Activity
import com.obsidianmedia.learnwithalphonso.FakeServer
import com.obsidianmedia.learnwithalphonso.FakeServer.Companion.json
import com.obsidianmedia.learnwithalphonso.MainDispatcherRule
import com.obsidianmedia.learnwithalphonso.awaitTrue
import com.obsidianmedia.learnwithalphonso.billing.BillingPackage
import com.obsidianmedia.learnwithalphonso.billing.BillingPort
import com.obsidianmedia.learnwithalphonso.billing.EntitlementStore
import com.obsidianmedia.learnwithalphonso.core.content.Course
import com.obsidianmedia.learnwithalphonso.core.logic.BillingPeriodUnit
import com.obsidianmedia.learnwithalphonso.core.net.AiConversationClient
import com.obsidianmedia.learnwithalphonso.core.net.ApiHttp
import com.obsidianmedia.learnwithalphonso.core.net.TutorConversationClient
import com.obsidianmedia.learnwithalphonso.ui.lesson.GeneratedPracticeViewModel
import com.obsidianmedia.learnwithalphonso.ui.lesson.PracticeStatus
import com.obsidianmedia.learnwithalphonso.ui.practice.ConversationPhase
import com.obsidianmedia.learnwithalphonso.ui.practice.InstantRecorder
import com.obsidianmedia.learnwithalphonso.ui.practice.ReplyPlayer
import io.ktor.http.HttpStatusCode
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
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

class HectorAndBillingTest {
    @get:Rule val main = MainDispatcherRule()

    private fun server(tutorError: Boolean = false, hang: Boolean = false, slowTutor: Boolean = false, practice: String = """{"questions":[{"prompt":"p1","choices":["a","b"],"answerIndex":0,"explanation":"e"},{"prompt":"p2","choices":["c","d"],"answerIndex":1,"explanation":"e2"}]}""") = FakeServer { req ->
        when {
            req.path.endsWith("/api/stt") -> json("""{"text":"hello hector"}""")
            req.path.endsWith("/api/hector-respond") -> if (slowTutor) { delay(600); json("""{"request_id":"r","session_id":"s","agent":"tutor","reply":"Late reply","audio_base64":"AQID","tts_model":"m","tts_provider":"p","language":"en","state":"ok","timings_ms":{"llm":1,"tts":2,"total":3}}""") } else if (tutorError) json("""{"error":"tutor-unavailable","detail":"tutor is resting"}""", HttpStatusCode.ServiceUnavailable) else json("""{"request_id":"r","session_id":"s","agent":"tutor","reply":"Hello! Ready to practice?","audio_base64":"AQID","tts_model":"m","tts_provider":"p","language":"en","state":"ok","timings_ms":{"llm":1,"tts":2,"total":3}}""")
            req.path.endsWith("/api/generate-practice") -> { if (hang) delay(5_000); json(practice) }
            req.query["select"] == "cefr_level" -> json("""[{"cefr_level":"B2"}]""")
            req.path.endsWith("weakness_events") -> json("""[{"category":"past-tense","event_type":"detected","created_at":"2026-09-01T00:00:00+00:00"}]""")
            else -> json("[]")
        }
    }

    private fun ai(s: FakeServer) = AiConversationClient(ApiHttp("https://api.example", { "tok" }, s.engine))
    private fun tutor(s: FakeServer) = TutorConversationClient(ApiHttp("https://api.example", { "tok" }, s.engine), "dev-1")

    @Test
    fun `hector follows the active course, in speech, level and the tutor's language`() = runBlocking {
        val s = server()
        val v = HectorViewModel(InstantRecorder(), { true }, tutor(s), ai(s), s.progressClient, ReplyPlayer { true }, sessionId = "sess-fr", course = Course.FRENCH)
        awaitTrue("context") { v.contextLoaded() }
        assertTrue("the level is the French course's", s.seen.any { it.query["select"] == "cefr_level" && it.query["language"] == "eq.fr" })
        v.pressBegan(); v.pressEnded()
        awaitTrue("turn") { v.state.value.phase == ConversationPhase.IDLE && v.state.value.turns.size == 2 }
        val body = Json.parseToJsonElement(s.seen.first { it.path.endsWith("/api/hector-respond") }.body).jsonObject
        assertEquals("fr", body["course"]!!.jsonPrimitive.content)
        assertEquals("fr", body["language"]!!.jsonPrimitive.content)
        assertEquals("the tutor is told the level", "B2", body["cefr_level"]!!.jsonPrimitive.content)
        assertTrue(Regex("(?s)name=\"?course\"?.{0,80}?\r?\n\r?\nfr").containsMatchIn(s.seen.first { it.path.endsWith("/api/stt") }.body))
    }

    @Test
    fun `the current learner turn goes only in text, never also in history, and there is no client priming turn`() = runBlocking {
        val s = server()
        val played = ArrayList<Int>()
        val v = HectorViewModel(InstantRecorder(), { true }, tutor(s), ai(s), s.progressClient, ReplyPlayer { b -> played.add(b.size); true }, sessionId = "sess-1")
        awaitTrue("context") { v.contextLoaded() }
        assertTrue("the server builds the memory: nothing is primed", v.historyForTutor().isEmpty())
        repeat(2) { i -> v.pressBegan(); v.pressEnded(); awaitTrue("turn $i") { v.state.value.phase == ConversationPhase.IDLE && v.state.value.turns.size == 2 * (i + 1) } }
        val bodies = s.seen.filter { it.path.endsWith("/api/hector-respond") }.map { Json.parseToJsonElement(it.body).jsonObject }
        assertEquals(2, bodies.size)
        bodies.forEach { b ->
            assertEquals("sess-1", b["session_id"]!!.jsonPrimitive.content)
            val history = b["history"]!!.jsonArray
            assertEquals(0, history.count { it.jsonObject["content"]!!.jsonPrimitive.content.startsWith("[Background for you") })
        }
        // The first call has nothing before the learner's turn; the second has the first exchange (user + reply).
        assertEquals(0, bodies[0]["history"]!!.jsonArray.size)
        assertEquals(2, bodies[1]["history"]!!.jsonArray.size)
        assertEquals(listOf(3, 3), played)
        assertEquals("dev-1", s.seen.first { it.path.endsWith("/api/hector-respond") }.headers["X-Alphonso-Device-Id"])
    }

    @Test
    fun `a reply that arrives after hang-up is kept in the transcript but never played`() = runBlocking {
        val s = server(slowTutor = true)
        val played = ArrayList<Int>()
        val v = HectorViewModel(InstantRecorder(), { true }, tutor(s), ai(s), s.progressClient, ReplyPlayer { b -> played.add(b.size); true })
        v.pressBegan(); v.pressEnded()
        awaitTrue("thinking") { v.state.value.phase == ConversationPhase.THINKING }
        v.hangUp()
        awaitTrue("reply") { v.state.value.turns.size == 2 && v.state.value.phase == ConversationPhase.IDLE }
        assertEquals("Late reply", v.state.value.turns.last().content)
        assertEquals("nothing is spoken after the call ended", emptyList<Int>(), played)
        // Calling again: the next turn speaks as usual.
        v.pressBegan(); v.pressEnded()
        awaitTrue("next turn") { v.state.value.turns.size == 4 && v.state.value.phase == ConversationPhase.IDLE }
        assertEquals(listOf(3), played)
    }

    @Test
    fun `a tutor failure shows the generic copy, never the server detail text`() = runBlocking {
        val s = server(tutorError = true)
        val v = HectorViewModel(InstantRecorder(), { true }, tutor(s), ai(s), s.progressClient, ReplyPlayer { true })
        v.pressBegan(); v.pressEnded()
        awaitTrue("error") { v.state.value.error != null }
        assertEquals(AiErrorCopy.GENERIC, v.state.value.error)
    }

    private class FakePort(var pro: Boolean = false, val failPurchase: Boolean = false) : BillingPort {
        override suspend fun logIn(userId: String) = pro
        override suspend fun isPro() = pro
        override suspend fun packages() = listOf(BillingPackage("monthly", "\$4.99", BillingPeriodUnit.MONTH, 1))
        override suspend fun purchase(activity: Activity, pkg: BillingPackage): Boolean { if (failPurchase) throw IllegalStateException("cancelled"); pro = true; return true }
        override suspend fun restore() = pro
    }

    @Test
    fun `entitlement store without a port reports the build has no subscriptions`() = runBlocking {
        val store = EntitlementStore(null)
        store.login("u1"); store.refresh(); store.loadOffering(); store.restorePurchases()
        assertFalse(store.isPro)
        assertTrue(store.state.value.packages.isEmpty())
        assertEquals("Subscriptions aren't available in this build yet.", store.state.value.error)
    }

    @Test
    fun `entitlement store over a port logs in, lists packages, purchases and reports failures`() = runBlocking {
        val store = EntitlementStore(FakePort())
        store.login("u1")
        assertFalse(store.isPro)
        store.loadOffering()
        assertEquals(listOf("monthly"), store.state.value.packages.map { it.id })
        assertNull(store.state.value.error)
        val failing = EntitlementStore(FakePort(failPurchase = true))
        failing.purchase(FakeActivity, BillingPackage("monthly", "x", null, 1))
        assertEquals("Purchase couldn't be completed. Please try again.", failing.state.value.error)
        assertFalse(failing.isPro)
        val port = FakePort()
        val ok = EntitlementStore(port)
        ok.purchase(FakeActivity, BillingPackage("monthly", "x", null, 1))
        assertTrue(ok.isPro)
        port.pro = true
        val restored = EntitlementStore(port)
        restored.restorePurchases()
        assertTrue(restored.isPro)
    }

    /** A store whose reads can be switched off, like the network. */
    private class FlakyPort(var pro: Boolean, var offline: Boolean = false) : BillingPort {
        override suspend fun logIn(userId: String): Boolean { if (offline) throw java.io.IOException("offline"); return pro }
        override suspend fun isPro(): Boolean { if (offline) throw java.io.IOException("offline"); return pro }
        override suspend fun packages() = emptyList<BillingPackage>()
        override suspend fun purchase(activity: Activity, pkg: BillingPackage) = pro
        override suspend fun restore() = pro
    }

    @Test
    fun `an offline Pro learner keeps the last known Pro and never has hearts`() = runBlocking {
        val port = FlakyPort(pro = true)
        val store = EntitlementStore(port)
        store.login("u1")
        assertTrue(store.heartsUnlimited)
        port.offline = true
        store.refresh()
        assertTrue("a failed read must not turn Pro into free", store.isPro)
        assertTrue(store.state.value.known)
        assertTrue(store.heartsUnlimited)
    }

    @Test
    fun `Pro not read yet is unknown and counts as unlimited hearts, only a known free learner has hearts`() = runBlocking {
        val port = FlakyPort(pro = false, offline = true)
        val store = EntitlementStore(port)
        store.refresh()
        assertFalse("a failed first read stays unknown", store.state.value.known)
        assertTrue(store.heartsUnlimited)
        port.offline = false
        store.refresh()
        assertTrue(store.state.value.known)
        assertFalse(store.heartsUnlimited)
    }

    @Test
    fun `an offline cold start asks again by logging in, and never reads the anonymous identity as free`() = runBlocking {
        val port = FlakyPort(pro = true, offline = true)
        val store = EntitlementStore(port)
        store.login("u1")
        assertFalse(store.state.value.known)
        store.retryIfUnknown()
        assertFalse("still offline: still unknown", store.state.value.known)
        port.offline = false
        store.retryIfUnknown()
        assertTrue(store.state.value.known)
        assertTrue(store.isPro)
    }

    @Test
    fun `a sign-out during an in-flight retry leaves the store signed out, never Pro`() = runBlocking {
        val gate = kotlinx.coroutines.CompletableDeferred<Unit>()
        val entered = kotlinx.coroutines.CompletableDeferred<Unit>()
        var blockNextLogIn = false
        val port = object : BillingPort {
            var loggedInAs: String? = null
            override suspend fun logIn(userId: String): Boolean {
                if (blockNextLogIn) { entered.complete(Unit); gate.await() } else throw java.io.IOException("offline")
                loggedInAs = userId
                return true
            }
            override suspend fun isPro() = true
            override suspend fun packages() = emptyList<BillingPackage>()
            override suspend fun purchase(activity: Activity, pkg: BillingPackage) = true
            override suspend fun restore() = true
            override suspend fun logOut() { loggedInAs = null }
            override fun isAnonymous() = loggedInAs == null
        }
        val store = EntitlementStore(port)
        store.login("u1")
        assertFalse(store.state.value.known)
        blockNextLogIn = true
        val retry = launch(kotlinx.coroutines.Dispatchers.Default) { store.retryIfUnknown() }
        entered.await()
        val reset = launch(kotlinx.coroutines.Dispatchers.Default) { store.reset() }
        gate.complete(Unit)
        retry.join(); reset.join()
        assertFalse("the stale retry must not put u1's Pro on a signed-out device", store.isPro)
        assertFalse(store.state.value.known)
        assertEquals(null, store.identity.value)
        assertFalse("nothing left to retry after a sign-out", store.shouldRetry())
        store.retryIfUnknown()
        assertFalse(store.isPro)
        assertEquals("the store is logged out, not identified as u1", null, port.loggedInAs)
    }

    /** logIn blocks on the first call (until [gate] opens) and records every call; [answers] are the later results. */
    private class GatedPort(val gate: kotlinx.coroutines.CompletableDeferred<Unit>, val entered: kotlinx.coroutines.CompletableDeferred<Unit>, val answers: List<Boolean?>) : BillingPort {
        val calls = java.util.Collections.synchronizedList(mutableListOf<String>())
        override suspend fun logIn(userId: String): Boolean {
            calls.add(userId)
            val n = calls.size
            if (n == 1) { entered.complete(Unit); gate.await() }
            return answers.getOrNull(n - 1) ?: throw java.io.IOException("offline")
        }
        override suspend fun isPro() = true
        override suspend fun packages() = emptyList<BillingPackage>()
        override suspend fun purchase(activity: Activity, pkg: BillingPackage) = true
        override suspend fun restore() = true
        override suspend fun logOut() {}
        override fun isAnonymous() = true
    }

    @Test
    fun `a retry bails before calling the store when a sign-out happened while it waited for the lock`() = runBlocking {
        val gate = kotlinx.coroutines.CompletableDeferred<Unit>()
        val entered = kotlinx.coroutines.CompletableDeferred<Unit>()
        val port = GatedPort(gate, entered, listOf(null, true))
        val store = EntitlementStore(port)
        val first = launch(kotlinx.coroutines.Dispatchers.Default) { store.login("u1") }
        entered.await()
        val retry = launch(kotlinx.coroutines.Dispatchers.Default) { store.retryIfUnknown() }
        delay(150)
        val reset = launch(kotlinx.coroutines.Dispatchers.Default) { store.reset() }
        delay(150)
        gate.complete(Unit)
        first.join(); retry.join(); reset.join()
        assertEquals("only the first login reached the store", listOf("u1"), port.calls.toList())
        assertFalse(store.isPro)
        assertFalse(store.state.value.known)
    }

    @Test
    fun `a retry does not log in a second time after the first login succeeded`() = runBlocking {
        val gate = kotlinx.coroutines.CompletableDeferred<Unit>()
        val entered = kotlinx.coroutines.CompletableDeferred<Unit>()
        val port = GatedPort(gate, entered, listOf(true, true))
        val store = EntitlementStore(port)
        val first = launch(kotlinx.coroutines.Dispatchers.Default) { store.login("u1") }
        entered.await()
        val retry = launch(kotlinx.coroutines.Dispatchers.Default) { store.retryIfUnknown() }
        delay(150)
        gate.complete(Unit)
        first.join(); retry.join()
        assertEquals(listOf("u1"), port.calls.toList())
        assertTrue(store.isPro)
    }

    @Test
    fun `a login queued before a sign-out is dropped and never writes after it`() = runBlocking {
        val gate = kotlinx.coroutines.CompletableDeferred<Unit>()
        val entered = kotlinx.coroutines.CompletableDeferred<Unit>()
        val port = GatedPort(gate, entered, listOf(false, true))
        val store = EntitlementStore(port)
        val b = launch(kotlinx.coroutines.Dispatchers.Default) { store.login("b") }
        entered.await()
        val a = launch(kotlinx.coroutines.Dispatchers.Default) { store.login("a") }
        delay(150)
        val reset = launch(kotlinx.coroutines.Dispatchers.Default) { store.reset() }
        delay(150)
        gate.complete(Unit)
        b.join(); a.join(); reset.join()
        assertEquals("the queued login never reached the store", listOf("b"), port.calls.toList())
        assertFalse("a login queued before the sign-out must not write after it", store.isPro)
        assertFalse(store.state.value.known)
        assertEquals(null, store.identity.value)
    }

    @Test
    fun `a retry repeats the login and never sets the account`() = runBlocking {
        val port = FlakyPort(pro = true, offline = true)
        val store = EntitlementStore(port)
        store.retryIfUnknown()
        assertFalse("no account yet: nothing to repeat", store.shouldRetry())
        store.login("u1")
        assertTrue(store.shouldRetry())
        port.offline = false
        store.retryIfUnknown()
        assertTrue(store.isPro)
        assertEquals("u1", store.identity.value)
    }

    @Test
    fun `with no store key a retry resolves to known free`() = runBlocking {
        val store = EntitlementStore(null)
        store.retryIfUnknown()
        assertTrue(store.state.value.known)
        assertFalse(store.isPro)
    }

    @Test
    fun `the store keeps where the Pro was bought, for Manage Subscription`() = runBlocking {
        val port = object : BillingPort {
            override suspend fun logIn(userId: String) = true
            override suspend fun isPro() = true
            override suspend fun packages() = emptyList<BillingPackage>()
            override suspend fun purchase(activity: Activity, pkg: BillingPackage) = true
            override suspend fun restore() = true
            override suspend fun subscriptionInfo() = com.obsidianmedia.learnwithalphonso.billing.SubscriptionInfo("PLAY_STORE", "pro_monthly:base", null)
        }
        val store = EntitlementStore(port)
        store.login("u1")
        assertEquals("PLAY_STORE", store.state.value.subscription?.storeName)
        assertEquals("pro_monthly:base", store.state.value.subscription?.productId)
    }

    @Test
    fun `a restore or purchase refreshes where Pro was bought, so Manage routes at once`() = runBlocking {
        val port = object : BillingPort {
            var pro = true
            var info: com.obsidianmedia.learnwithalphonso.billing.SubscriptionInfo? =
                com.obsidianmedia.learnwithalphonso.billing.SubscriptionInfo("STRIPE", "web_yearly", "https://manage.example/x")
            var gift = false
            override suspend fun logIn(userId: String) = false
            override suspend fun isPro() = pro
            override suspend fun packages() = emptyList<BillingPackage>()
            override suspend fun purchase(activity: Activity, pkg: BillingPackage) = pro
            override suspend fun restore() = pro
            override suspend fun isGift() = gift
            override suspend fun subscriptionInfo() = info
        }
        val store = EntitlementStore(port)
        store.restorePurchases()
        assertEquals("STRIPE", store.state.value.subscription?.storeName)
        val route = com.obsidianmedia.learnwithalphonso.core.logic.ManageSubscription.route(
            store.state.value.isGift, store.state.value.subscription?.storeName, store.state.value.subscription?.managementUrl, "com.example", store.state.value.subscription?.productId,
        )
        assertEquals(com.obsidianmedia.learnwithalphonso.core.logic.ManageRoute.Web("https://manage.example/x"), route)
        // A purchase of a gift-less Play subscription replaces it.
        port.info = com.obsidianmedia.learnwithalphonso.billing.SubscriptionInfo("PLAY_STORE", "pro:base", null)
        store.purchase(FakeActivity, BillingPackage("monthly", "x", null, 1))
        assertEquals("PLAY_STORE", store.state.value.subscription?.storeName)
        // An empty restore clears it; a gift is flagged.
        port.pro = false
        store.restorePurchases()
        assertEquals(null, store.state.value.subscription)
        port.pro = true; port.gift = true
        store.restorePurchases()
        assertTrue(store.state.value.isGift)
    }

    @Test
    fun `restore reports whether anything was restored`() = runBlocking {
        val port = FlakyPort(pro = false)
        val store = EntitlementStore(port)
        assertFalse(store.restorePurchases())
        port.pro = true
        assertTrue(store.restorePurchases())
    }

    private object FakeActivity : Activity()

    /** A store that remembers who it is logged in as, like RevenueCat: Pro belongs to the logged-in user. */
    private class IdentityPort(
        private val proUsers: Set<String>,
        private val gate: kotlinx.coroutines.CompletableDeferred<Unit>? = null,
        /** Holds every logout on the network until completed. */
        private val logOutGate: kotlinx.coroutines.CompletableDeferred<Unit>? = null,
    ) : BillingPort {
        var appUser: String? = null
        var logOuts = 0
        override suspend fun logIn(userId: String): Boolean { gate?.await(); appUser = userId; return userId in proUsers }
        override suspend fun isPro() = appUser in proUsers
        override suspend fun packages() = emptyList<BillingPackage>()
        override suspend fun purchase(activity: Activity, pkg: BillingPackage) = false
        override suspend fun restore() = isPro()
        override suspend fun logOut() { logOutGate?.await(); logOuts++; appUser = null }
        override fun isAnonymous() = appUser == null
    }

    @Test
    fun `signing out logs the store out, so the next account does not inherit Pro`() = runBlocking {
        val port = IdentityPort(proUsers = setOf("sub_pro"))
        val store = EntitlementStore(port)
        store.login("sub_pro")
        assertTrue(store.isPro)
        store.reset()
        assertFalse("Pro is off the moment the account signs out", store.isPro)
        assertEquals(1, port.logOuts)
        assertNull("the store user is anonymous again", port.appUser)
        store.refresh()
        assertFalse("and a refresh before the next sign-in finds no Pro", store.isPro)
        store.login("free_user")
        assertFalse(store.isPro)
    }

    @Test
    fun `a late sign-out cleanup does not log out the account that has signed in since`() = runBlocking {
        // A signed out, B signed in and B's login finished before A's cleanup got to the store.
        val port = IdentityPort(proUsers = setOf("sub_b"))
        val store = EntitlementStore(port)
        store.login("sub_b")
        store.reset(isSignedOut = { false })
        assertTrue("B keeps its Pro", store.isPro)
        assertEquals("sub_b", port.appUser)
        assertEquals(0, port.logOuts)
    }

    @Test
    fun `a logout still on the network when the next account signs in lands before that account's login`() = runBlocking {
        val logOutGate = kotlinx.coroutines.CompletableDeferred<Unit>()
        val port = IdentityPort(proUsers = setOf("sub_b"), logOutGate = logOutGate).apply { appUser = "sub_a" }
        val store = EntitlementStore(port)
        var signedIn: String? = null
        val reset = launch(kotlinx.coroutines.Dispatchers.Default) { store.reset(isSignedOut = { signedIn == null }) }
        awaitTrue("A's logout is on the network") { !reset.isCompleted && !store.isPro }
        delay(50)
        signedIn = "b"
        val login = launch(kotlinx.coroutines.Dispatchers.Default) { store.login("sub_b") }
        delay(50)
        logOutGate.complete(Unit)
        reset.join(); login.join()
        assertEquals("the store ends as B, not logged out after B's login", "sub_b", port.appUser)
        assertTrue(store.isPro)
        assertEquals("A was logged out once; nothing logged B out", 1, port.logOuts)
    }

    @Test
    fun `a login still in flight at sign-out does not put that account's Pro back`() = runBlocking {
        val gate = kotlinx.coroutines.CompletableDeferred<Unit>()
        val port = IdentityPort(proUsers = setOf("sub_pro"), gate = gate)
        val store = EntitlementStore(port)
        val login = launch(kotlinx.coroutines.Dispatchers.Default) { store.login("sub_pro") }
        kotlinx.coroutines.delay(50)
        // On its own job, as the app runs it: the reset waits for the login's store call to finish.
        val reset = launch(kotlinx.coroutines.Dispatchers.Default) { store.reset() }
        kotlinx.coroutines.delay(50)
        gate.complete(Unit)
        login.join(); reset.join()
        assertFalse(store.isPro)
        assertNull("and the store ends logged out", port.appUser)
    }

    @Test
    fun `generated practice walks questions, reports empty, and maps a timeout`() = runBlocking {
        val v = GeneratedPracticeViewModel(ai(server()), "u1l1", Course.ENGLISH)
        v.generate()
        awaitTrue("ready") { v.state.value.status == PracticeStatus.READY }
        assertEquals(2, v.state.value.questions.size)
        v.pick("a"); v.check(); assertTrue(v.state.value.checked); v.next()
        assertEquals(1, v.state.value.idx)
        v.pick("d"); v.check(); v.next()
        assertTrue(v.state.value.done)
        val empty = GeneratedPracticeViewModel(ai(server(practice = """{"questions":[]}""")), "u1l1", Course.ENGLISH)
        empty.generate()
        awaitTrue("empty") { empty.state.value.status == PracticeStatus.EMPTY }
        // Plan 3 Review Focus 5: a hanging server ends in TIMEOUT, not a spinner (short timeout for the test).
        val slow = ai(server(hang = true))
        val timeout = runCatching { slow.generatePractice("u1l1", "en", timeoutMs = 100) }.exceptionOrNull()
        assertTrue(timeout is com.obsidianmedia.learnwithalphonso.core.net.AiConversationError.Timeout)
    }
}
