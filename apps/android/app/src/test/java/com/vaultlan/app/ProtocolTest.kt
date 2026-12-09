package com.vaultlan.app

import com.vaultlan.app.network.DeviceStatus
import com.vaultlan.app.network.Envelope
import com.vaultlan.app.network.MessageType
import com.vaultlan.app.security.PairingCrypto
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Test

class ProtocolTest {
    @Test
    fun sharedSasVector() {
        assertEquals("713-515", PairingCrypto.sas(ByteArray(32) { it.toByte() },
            ByteArray(32) { 0x11 }, ByteArray(32) { 0x22 }))
    }

    @Test
    fun sharedDeviceStatusEnvelope() {
        val json = """{"id":"b983e81d-ef97-433b-a2c5-5870c8967cbe","ts":1765210000123,"type":"DEVICE_STATUS","payload":{"batteryLevel":84,"isCharging":false,"deviceName":"Galaxy S24","freeStorageBytes":42000000000}}"""
        val envelope = Envelope.parse(json)
        assertEquals(MessageType.DEVICE_STATUS, envelope.type)
        assertEquals(DeviceStatus(84, false, "Galaxy S24", 42_000_000_000L), DeviceStatus.parse(envelope.payload))
        val encoded = envelope.encode()
        val roundTrip = Envelope.parse(encoded)
        assertEquals(envelope.id, roundTrip.id)
        assertEquals(envelope.timestamp, roundTrip.timestamp)
        assertEquals(envelope.type, roundTrip.type)
        assertEquals(DeviceStatus.parse(envelope.payload), DeviceStatus.parse(roundTrip.payload))
        assertEquals(setOf("id", "ts", "type", "payload"), JSONObject(encoded).keys().asSequence().toSet())
        assertEquals(setOf("batteryLevel", "isCharging", "deviceName", "freeStorageBytes"),
            roundTrip.payload.keys().asSequence().toSet())
    }
}
