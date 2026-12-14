package com.vaultlan.app.network

import org.json.JSONObject
import java.net.Inet4Address
import java.net.InetAddress
import java.util.UUID

internal const val MAX_MESSAGE = 64 * 1024

internal enum class MessageType {
    PAIR_REQUEST, PAIR_CHALLENGE, PAIR_CONFIRM, PAIR_REJECT, PING, PONG, DEVICE_STATUS,
    NOTIFICATION_POST, NOTIFICATION_ACTION, TWO_FA_DETECTED, CLIPBOARD_SYNC, OPEN_URL,
    FILE_OFFER, FILE_ACCEPT, FILE_REJECT, FILE_PROGRESS, FILE_COMPLETE, FILE_CANCEL,
    MEDIA_STATE, MEDIA_COMMAND, INPUT_EVENT, INPUT_STATE, ACTIVE_WINDOW_STATE,
    SLEEP_TIMER_COMMAND, PHONE_STATE, PHONE_COMMAND, RING_DEVICE,
    SCAN_CAPTURE_REQUEST, BARCODE_SCAN_REQUEST, BARCODE_SCAN_RESULT,
    TELEPROMPTER_SYNC, SYSTEM_STATS_SUBSCRIBE, SYSTEM_STATS,
    CUSTOM_MACROS_SYNC, CUSTOM_MACRO_EXEC,
}

internal data class Envelope(val id: UUID, val timestamp: Long, val type: MessageType, val payload: JSONObject) {
    fun encode(): String = JSONObject()
        .put("id", id.toString())
        .put("ts", timestamp)
        .put("type", type.name)
        .put("payload", payload)
        .toString()

    companion object {
        fun create(type: MessageType, payload: JSONObject) = Envelope(UUID.randomUUID(), System.currentTimeMillis(), type, payload)

        fun parse(text: String): Envelope {
            require(text.toByteArray(Charsets.UTF_8).size <= MAX_MESSAGE)
            val json = JSONObject(text)
            val timestamp = json.getLong("ts").also { require(it >= 0) }
            return Envelope(parseUuid(json.getString("id")), timestamp, MessageType.valueOf(json.getString("type")), json.getJSONObject("payload"))
        }
    }
}

internal fun parseUuid(text: String): UUID = UUID.fromString(text).also {
    require(it.version() == 4 && it.variant() == 2 && it.toString() == text)
}

internal fun ipv4(text: String): Inet4Address {
    val parts = text.split('.')
    require(parts.size == 4)
    val bytes = parts.map { part ->
        require(part.isNotEmpty() && part.length <= 3 && part.all { it in '0'..'9' })
        val value = part.toInt()
        require(value in 0..255 && part == value.toString())
        value.toByte()
    }.toByteArray()
    return (InetAddress.getByAddress(bytes) as Inet4Address).also {
        require(!it.isAnyLocalAddress && !it.isLoopbackAddress && !it.isLinkLocalAddress && !it.isMulticastAddress)
    }
}

internal fun cleanName(value: String) = value.trim().also {
    require(it.isNotEmpty() && it.codePointCount(0, it.length) <= 96 && it.none(Char::isISOControl))
}

internal data class DeviceStatus(
    val batteryLevel: Int, val isCharging: Boolean, val deviceName: String, val freeStorageBytes: Long,
) {
    fun json(): JSONObject = JSONObject().put("batteryLevel", batteryLevel).put("isCharging", isCharging)
        .put("deviceName", deviceName).put("freeStorageBytes", freeStorageBytes)

    companion object {
        fun parse(json: JSONObject) = DeviceStatus(
            json.getInt("batteryLevel").also { require(it in 0..100) },
            json.getBoolean("isCharging"), cleanName(json.getString("deviceName")),
            json.getLong("freeStorageBytes").also { require(it >= 0) },
        )
    }
}
