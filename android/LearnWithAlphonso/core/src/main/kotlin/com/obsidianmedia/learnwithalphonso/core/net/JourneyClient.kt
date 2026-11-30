package com.obsidianmedia.learnwithalphonso.core.net

import com.obsidianmedia.learnwithalphonso.core.journey.JourneyApi
import com.obsidianmedia.learnwithalphonso.core.journey.JourneyBodies
import com.obsidianmedia.learnwithalphonso.core.journey.JourneyDecoding
import com.obsidianmedia.learnwithalphonso.core.journey.JourneyError
import com.obsidianmedia.learnwithalphonso.core.journey.JourneyResult
import com.obsidianmedia.learnwithalphonso.core.journey.JourneyShareMade
import com.obsidianmedia.learnwithalphonso.core.journey.ShareInclude
import com.obsidianmedia.learnwithalphonso.core.journey.JourneyState
import com.obsidianmedia.learnwithalphonso.core.rehearsal.Rehearsal
import io.ktor.client.statement.HttpResponse
import io.ktor.client.statement.bodyAsText
import kotlinx.coroutines.CancellationException
import kotlinx.serialization.json.JsonObject

/**
 * Calls `/api/journey` (src/routes/api/journey.ts): GET ?course= for the state, POST for start, set_date, start_step, skip,
 * unskip, end and delete. A refusal never throws: it is a [JourneyResult.Failed] with the error the server's code means, so a
 * screen shows words, never a status. A request that did not get an answer, or an answer that is not a journey state, is
 * [JourneyError.FAILED]: a retry, never "no journey". Auth and the one refresh-and-retry on a 401 live in [ApiHttp].
 */
class JourneyClient(private val http: ApiHttp) : JourneyApi {
    override suspend fun state(course: String): JourneyResult<JourneyState> =
        send({ http.get(PATH, mapOf("course" to course)) }) { JourneyDecoding.state(it) }

    override suspend fun start(templateId: String, anchorDate: String?): JourneyResult<JourneyState> =
        post(JourneyBodies.start(templateId, anchorDate)) { JourneyDecoding.state(it) }

    override suspend fun setDate(id: String, anchorDate: String?): JourneyResult<JourneyState> =
        post(JourneyBodies.setDate(id, anchorDate)) { JourneyDecoding.state(it) }

    override suspend fun startStep(id: String, stepKey: String): JourneyResult<Rehearsal> =
        post(JourneyBodies.step("start_step", id, stepKey)) { JourneyDecoding.rehearsal(it) }

    override suspend fun skip(id: String, stepKey: String): JourneyResult<JourneyState> =
        post(JourneyBodies.step("skip", id, stepKey)) { JourneyDecoding.state(it) }

    override suspend fun unskip(id: String, stepKey: String): JourneyResult<JourneyState> =
        post(JourneyBodies.step("unskip", id, stepKey)) { JourneyDecoding.state(it) }

    override suspend fun end(id: String): JourneyResult<JourneyState> =
        post(JourneyBodies.journey("end", id)) { JourneyDecoding.state(it) }

    override suspend fun delete(id: String): JourneyResult<JourneyState> =
        post(JourneyBodies.journey("delete", id)) { JourneyDecoding.state(it) }

    override suspend fun createShare(id: String, label: String, include: ShareInclude): JourneyResult<JourneyShareMade> =
        post(JourneyBodies.shareCreate(id, label, include)) { JourneyDecoding.shareMade(it) }

    override suspend fun revokeShare(id: String): JourneyResult<JourneyState> =
        post(JourneyBodies.journey("share_revoke", id)) { JourneyDecoding.state(it) }

    private suspend fun <T : Any> post(body: JsonObject, decode: (String) -> T?): JourneyResult<T> =
        send({ http.post(PATH, body) }, decode)

    private suspend fun <T : Any> send(call: suspend () -> HttpResponse, decode: (String) -> T?): JourneyResult<T> {
        val response: HttpResponse
        val text: String
        try {
            response = call()
            text = response.bodyAsText()
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            return JourneyResult.Failed(JourneyError.FAILED)
        }
        val status = response.status.value
        if (status !in 200..299) return JourneyResult.Failed(JourneyDecoding.error(status, text))
        val value = decode(text) ?: return JourneyResult.Failed(JourneyError.FAILED)
        return JourneyResult.Ok(value)
    }

    companion object {
        const val PATH = "api/journey"
    }
}
