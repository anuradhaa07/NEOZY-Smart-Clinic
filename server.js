
const express = require("express");
const dotenv = require("dotenv");
const crypto = require("crypto");

dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;

const whatsappMessageStatuses = new Map();

// Preserve raw request body for Meta signature verification.
app.use(express.json({
    verify: (req, res, buffer) => {
        req.rawBody = Buffer.from(buffer);
    }
}));

app.use(express.static(__dirname));

// Health check
app.get("/api/health", (req, res) => {
    res.json({
        success: true,
        message: "NEOZY Backend is running!"
    });
});

// ======================================
// WHATSAPP APPOINTMENT CONFIRMATION
// ======================================

app.post("/api/whatsapp/send-appointment", async (req, res) => {
    try {
        const {
            patientName,
            doctorName,
            clinicName,
            date,
            session,
            tokenNumber,
            clinicAddress,
            consent
        } = req.body;

        if (consent !== true) {
            return res.status(200).json({
                success: true,
                status: "not_sent",
                message: "WhatsApp consent not provided."
            });
        }

        const accessToken = process.env.WHATSAPP_ACCESS_TOKEN;
        const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID;
        const recipient = process.env.WHATSAPP_TEST_RECIPIENT;
        const apiVersion = process.env.GRAPH_API_VERSION;
        const templateName = process.env.WHATSAPP_TEMPLATE_NAME;
        const language = process.env.WHATSAPP_TEMPLATE_LANGUAGE;

        if (
            !accessToken ||
            !phoneNumberId ||
            !recipient ||
            !apiVersion ||
            !templateName ||
            !language
        ) {
            return res.status(500).json({
                success: false,
                status: "failed",
                message: "WhatsApp configuration is incomplete."
            });
        }

        if (process.env.WHATSAPP_TEMPLATE_APPROVED !== "true") {
            return res.status(409).json({
                success: false,
                status: "pending_approval",
                message: "WhatsApp template is not approved yet."
            });
        }

        const details = [
            patientName,
            doctorName,
            clinicName,
            date,
            session,
            tokenNumber,
            clinicAddress
        ];

        if (details.some(value =>
            typeof value !== "string" || !value.trim()
        )) {
            return res.status(400).json({
                success: false,
                status: "failed",
                message: "Please provide all appointment details."
            });
        }

        // Always send only to Meta-authorized test recipient.
        const testRecipient = recipient.replace(/[+\s()-]/g, "");

        const parameters = details.map(value => ({
            type: "text",
            text: value.trim()
        }));

        const payload = {
            messaging_product: "whatsapp",
            recipient_type: "individual",
            to: testRecipient,
            type: "template",
            template: {
                name: templateName,
                language: { code: language },
                components: [{
                    type: "body",
                    parameters
                }]
            }
        };

        console.log("WhatsApp appointment request received.");

        const response = await fetch(
            `https://graph.facebook.com/${apiVersion}/${phoneNumberId}/messages`,
            {
                method: "POST",
                headers: {
                    Authorization: `Bearer ${accessToken}`,
                    "Content-Type": "application/json"
                },
                body: JSON.stringify(payload)
            }
        );

        const result = await response.json();

        if (!response.ok) {
            console.error("WhatsApp API error:", result.error?.message);

            return res.status(502).json({
                success: false,
                status: "failed",
                message: "WhatsApp message could not be accepted.",
                error: result.error?.message || "WhatsApp API error"
            });
        }

        const messageId = result.messages?.[0]?.id || null;

        if (messageId) {
            whatsappMessageStatuses.set(messageId, {
                messageId,
                status: "accepted",
                updatedAt: new Date().toISOString(),
                recipient: testRecipient
            });
        }

        console.log("WhatsApp API accepted message:", messageId || "No ID returned");

        return res.status(200).json({
            success: true,
            status: "accepted",
            message: "WhatsApp API accepted the message request.",
            messageId
        });

    } catch (error) {
        console.error("WhatsApp integration error:", error.message);

        return res.status(500).json({
            success: false,
            status: "failed",
            message: "Internal server error."
        });
    }
});

// ======================================
// WEBHOOK VERIFICATION (GET)
// ======================================

app.get("/api/whatsapp/webhook", (req, res) => {
    const mode = req.query["hub.mode"];
    const token = req.query["hub.verify_token"];
    const challenge = req.query["hub.challenge"];

    const verifyToken = process.env.WHATSAPP_VERIFY_TOKEN;

    if (
        mode === "subscribe" &&
        token &&
        verifyToken &&
        token === verifyToken
    ) {
        console.log("NEOZY WhatsApp webhook verified.");
        return res.status(200).send(challenge);
    }

    console.warn("WhatsApp webhook verification failed.");
    return res.sendStatus(403);
});

// ======================================
// VERIFY META WEBHOOK SIGNATURE
// ======================================

function verifyMetaSignature(req) {
    const appSecret = process.env.WHATSAPP_APP_SECRET;
    const signature = req.get("x-hub-signature-256");

    if (!appSecret || !signature || !req.rawBody) {
        return false;
    }

    const expectedSignature =
        "sha256=" +
        crypto
            .createHmac("sha256", appSecret)
            .update(req.rawBody)
            .digest("hex");

    const receivedBuffer = Buffer.from(signature);
    const expectedBuffer = Buffer.from(expectedSignature);

    if (receivedBuffer.length !== expectedBuffer.length) {
        return false;
    }

    return crypto.timingSafeEqual(
        receivedBuffer,
        expectedBuffer
    );
}

// ======================================
// RECEIVE WHATSAPP WEBHOOK EVENTS (POST)
// ======================================

app.post("/api/whatsapp/webhook", (req, res) => {
    try {
        console.log("=================================");
        console.log("NEOZY: WhatsApp webhook POST received.");

        if (!verifyMetaSignature(req)) {
            console.warn("Webhook rejected: Invalid Meta signature.");
            return res.sendStatus(401);
        }

        console.log("Meta signature verified successfully.");

        const body = req.body || {};

        console.log("Webhook object:", body.object || "Unknown");

        const entries = body.entry || [];

        if (entries.length === 0) {
            console.log("Webhook received with no entries.");
        }

        for (const entry of entries) {
            const changes = entry.changes || [];

            for (const change of changes) {
                const value = change.value || {};

                // Incoming WhatsApp messages
                const messages = value.messages || [];

                for (const message of messages) {
                    console.log("Incoming WhatsApp message:", {
                        from: message.from,
                        type: message.type,
                        messageId: message.id,
                        timestamp: message.timestamp
                    });
                }

                // Message delivery status updates
                const statuses = value.statuses || [];

                for (const item of statuses) {
                    const messageId = item.id;
                    const messageStatus = item.status;

                    if (!messageId || !messageStatus) {
                        continue;
                    }

                    const previous =
                        whatsappMessageStatuses.get(messageId) || {};

                    const statusRecord = {
                        ...previous,
                        messageId,
                        status: messageStatus,
                        recipient: item.recipient_id || previous.recipient || null,
                        updatedAt: item.timestamp
                            ? new Date(
                                Number(item.timestamp) * 1000
                            ).toISOString()
                            : new Date().toISOString(),
                        errors: item.errors || []
                    };

                    whatsappMessageStatuses.set(
                        messageId,
                        statusRecord
                    );

                    console.log(
                        `NEOZY WhatsApp STATUS: ${messageStatus.toUpperCase()}`
                    );

                    console.log("Message ID:", messageId);

                    if (item.errors?.length) {
                        console.error("WhatsApp delivery errors:", item.errors);
                    }
                }
            }
        }

        console.log("Webhook event processed successfully.");
        console.log("=================================");

        return res.sendStatus(200);

    } catch (error) {
        console.error("WhatsApp webhook processing error:", error.message);
        return res.sendStatus(500);
    }
});

// ======================================
// CHECK MESSAGE STATUS
// ======================================

app.get("/api/whatsapp/status/:messageId", (req, res) => {
    const messageId = req.params.messageId;

    const statusRecord =
        whatsappMessageStatuses.get(messageId);

    if (!statusRecord) {
        return res.status(404).json({
            success: false,
            message: "Message status not found."
        });
    }

    return res.json({
        success: true,
        data: statusRecord
    });
});

// Start server
app.listen(PORT, () => {
    console.log(`NEOZY server running at http://localhost:${PORT}`);
});
