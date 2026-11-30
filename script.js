
/* ==========================================
   NEOZY SMART CLINIC - DEMO APPLICATION
   Fictional patient data only
   ========================================== */

let currentSession = "Morning";
let selectedPatientId = null;
let captureState = "Ready";
let nextId = 4;

const DOCTOR_NAME = "Dr. Rahul Mehta";
const CLINIC_NAME = "NEOZY Smart Clinic";
const CLINIC_ADDRESS = "NEOZY Clinic, New Delhi, India";

let patients = [
    {
        id: 1,
        token: 1,
        name: "Aarav Sharma",
        age: 28,
        phone: "0000000001",
        address: "25 Sample Street, New Delhi",
        session: "Morning",
        status: "Waiting",
        history: [
            {
                date: "10 October 2026",
                diagnosis: "Sample general consultation",
                notes: "Fictional demo medical record."
            }
        ],
        prescriptions: [
            {
                date: "10 October 2026",
                details: "Fictional sample prescription."
            }
        ],
        followup: "5 November 2026",
        whatsappStatus: "Not sent"
    },
    {
        id: 2,
        token: 2,
        name: "Riya Verma",
        age: 35,
        phone: "0000000002",
        address: "12 Demo Road, New Delhi",
        session: "Morning",
        status: "Waiting",
        history: [],
        prescriptions: [],
        followup: "Not scheduled",
        whatsappStatus: "Not sent"
    },
    {
        id: 3,
        token: 1,
        name: "Kabir Mehta",
        age: 42,
        phone: "0000000003",
        address: "8 Example Lane, New Delhi",
        session: "Evening",
        status: "Waiting",
        history: [],
        prescriptions: [],
        followup: "Not scheduled",
        whatsappStatus: "Not sent"
    }
];


/* ==========================================
   BASIC UTILITIES
========================================== */

function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, function (char) {
        return {
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#039;"
        }[char];
    });
}

function getPatientsBySession(session) {
    return patients
        .filter(patient => patient.session === session)
        .sort((a, b) => a.token - b.token);
}

function getSessionName(session) {
    return session === "Morning"
        ? "10:00 AM – 1:00 PM"
        : "6:00 PM – 9:00 PM";
}

function getTodayDate() {
    return new Date().toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "long",
        year: "numeric"
    });
}

function showToast(message) {
    const toast = document.getElementById("toast");

    if (!toast) return;

    toast.textContent = message;
    toast.classList.add("show");

    clearTimeout(window.toastTimer);

    window.toastTimer = setTimeout(() => {
        toast.classList.remove("show");
    }, 2800);
}


/* ==========================================
   WHATSAPP STATUS DISPLAY
========================================== */

function updateWhatsAppStatus(patient, status, message) {
    patient.whatsappStatus = status;

    const statusElement = document.getElementById("whatsappStatus");
    const noteElement = document.getElementById("whatsappDemoNote");

    // Only update the visible confirmation for the latest registration
    if (
        statusElement &&
        document.getElementById("whatsappPatientName")?.textContent === patient.name
    ) {
        statusElement.textContent = status;
        statusElement.className = "status-badge waiting";

        if (status === "Accepted") {
            statusElement.className = "status-badge completed";
        }

        if (noteElement) {
            noteElement.textContent = message;
        }
    }
}


/* ==========================================
   WHATSAPP CLOUD API INTEGRATION
========================================== */

async function sendWhatsAppAppointment(patient) {

    updateWhatsAppStatus(
        patient,
        "Sending...",
        "Connecting to the NEOZY backend..."
    );

    try {

        const response = await fetch("/api/whatsapp/send-appointment", {
            method: "POST",

            headers: {
                "Content-Type": "application/json"
            },

            body: JSON.stringify({

                patientName: patient.name,
                doctorName: DOCTOR_NAME,
                clinicName: CLINIC_NAME,
                date: getTodayDate(),
                session: `${patient.session} · ${getSessionName(patient.session)}`,
                tokenNumber: `NEOZY-${String(patient.token).padStart(3, "0")}`,
                clinicAddress: CLINIC_ADDRESS,

                // Consent must be true to request a message
                consent: true

                // Patient's registered phone number is deliberately
                // NOT sent as the WhatsApp recipient.
                // Backend uses the Meta-authorized test recipient.

            })
        });

        const result = await response.json();

        if (result.status === "pending_approval") {

            updateWhatsAppStatus(
                patient,
                "Pending Approval",
                "Not sent: Meta template approval is pending. Patient registration is successful."
            );

            showToast("WhatsApp template is awaiting Meta approval.");

            return;
        }

        if (result.status === "accepted" && response.ok) {

            updateWhatsAppStatus(
                patient,
                "Accepted",
                "Meta accepted the message request. Delivery confirmation is still awaited."
            );

            showToast("WhatsApp message request accepted.");

            return;
        }

        updateWhatsAppStatus(
            patient,
            "Failed",
            result.message || result.error || "WhatsApp message could not be sent."
        );

        showToast(result.message || "WhatsApp message failed.");

    } catch (error) {

        console.error("WhatsApp request error:", error);

        updateWhatsAppStatus(
            patient,
            "Failed",
            "Could not connect to the NEOZY backend. Patient registration is still successful."
        );

        showToast("WhatsApp connection failed. Patient is registered.");
    }
}


/* ==========================================
   SIDEBAR AND SCREEN NAVIGATION
========================================== */

function toggleSidebar() {
    document.getElementById("sidebar")?.classList.toggle("open");
}

function showScreen(screenName) {
    document.querySelectorAll(".screen").forEach(screen => {
        screen.classList.add("hidden");
    });

    document.getElementById(screenName)?.classList.remove("hidden");

    document.getElementById("receptionNav")
        ?.classList.toggle("active", screenName === "reception");

    document.getElementById("doctorNav")
        ?.classList.toggle("active", screenName === "doctor");

    document.getElementById("pageTitle").textContent =
        screenName === "reception"
            ? "Reception Desk"
            : "Doctor Dashboard";

    document.getElementById("sidebar")?.classList.remove("open");

    if (screenName === "reception") {
        renderReception();
    } else {
        renderDoctor();
    }
}


/* ==========================================
   SESSION MANAGEMENT
========================================== */

function changeSession(session) {
    currentSession = session;

    document.getElementById("morningTab")
        ?.classList.toggle("active", session === "Morning");

    document.getElementById("eveningTab")
        ?.classList.toggle("active", session === "Evening");

    document.getElementById("selectedSessionText").textContent =
        `${session} · ${getSessionName(session)}`;

    renderReception();

    showToast(`${session} session selected`);
}


/* ==========================================
   RECEPTION DASHBOARD
========================================== */

function renderReception() {
    const sessionPatients = getPatientsBySession(currentSession);

    const total = patients.length;
    const waiting = patients.filter(p => p.status === "Waiting").length;
    const completed = patients.filter(p => p.status === "Completed").length;

    document.getElementById("totalCount").textContent = total;
    document.getElementById("waitingCount").textContent = waiting;
    document.getElementById("completedCount").textContent = completed;

    document.getElementById("queueCount").textContent =
        `${sessionPatients.length} Patients`;

    const queue = document.getElementById("receptionQueue");
    const emptyQueue = document.getElementById("emptyQueue");

    if (!queue) return;

    if (sessionPatients.length === 0) {
        queue.innerHTML = "";
        emptyQueue?.classList.remove("hidden");
        return;
    }

    emptyQueue?.classList.add("hidden");

    queue.innerHTML = sessionPatients.map(patient => `
        <tr>
            <td><strong>NEOZY-${String(patient.token).padStart(3, "0")}</strong></td>
            <td>${escapeHTML(patient.name)}</td>
            <td>${patient.age}</td>
            <td>
                <span class="status-badge ${patient.status === "Completed" ? "completed" : "waiting"}">
                    ${escapeHTML(patient.status)}
                </span>
            </td>
        </tr>
    `).join("");
}


/* ==========================================
   TOKEN GENERATION
========================================== */

function getNextToken(session) {
    const sessionPatients = patients.filter(
        patient => patient.session === session
    );

    if (sessionPatients.length === 0) return 1;

    return Math.max(...sessionPatients.map(p => p.token)) + 1;
}

function showTokenConfirmation(patient) {
    const token = `NEOZY-${String(patient.token).padStart(3, "0")}`;

    document.getElementById("generatedToken").textContent = token;
    document.getElementById("tokenPatientName").textContent = patient.name;
    document.getElementById("tokenDate").textContent = getTodayDate();

    document.getElementById("tokenSession").textContent =
        `${patient.session} · ${getSessionName(patient.session)}`;

    document.getElementById("tokenConfirmation")
        .classList.remove("hidden");

    document.getElementById("whatsappPatientName").textContent = patient.name;
    document.getElementById("whatsappToken").textContent = token;
    document.getElementById("whatsappDate").textContent = getTodayDate();

    document.getElementById("whatsappSession").textContent =
        getSessionName(patient.session);

    const statusElement = document.getElementById("whatsappStatus");

    statusElement.textContent = patient.whatsappStatus || "Not sent";
    statusElement.className = "status-badge waiting";

    document.getElementById("whatsappDemoNote").textContent =
        "Test mode: Messages go only to the Meta-authorized test recipient.";

    document.getElementById("whatsappConfirmation")
        .classList.remove("hidden");
}


/* ==========================================
   REGISTER PATIENT
========================================== */

document.getElementById("patientForm").addEventListener("submit", function (event) {
    event.preventDefault();

    const name = document.getElementById("name").value.trim();
    const age = Number(document.getElementById("age").value);
    const phone = document.getElementById("phone").value.trim();

    // Address is optional
    const address =
        document.getElementById("address").value.trim() ||
        "Not provided";

    // Read consent BEFORE resetting the form
    const whatsappConsent =
        document.getElementById("whatsappConsent").checked;

    if (!name || !phone || !age) {
        showToast("Please complete all required fields.");
        return;
    }

    if (!/^[0-9]{10}$/.test(phone)) {
        showToast("Enter a valid 10-digit phone number.");
        return;
    }

    if (age < 1 || age > 120) {
        showToast("Please enter a valid age.");
        return;
    }

    const patient = {
        id: nextId++,
        token: getNextToken(currentSession),
        name,
        age,
        phone,
        address,
        session: currentSession,
        status: "Waiting",
        history: [],
        prescriptions: [],
        followup: "Not scheduled",
        whatsappStatus: whatsappConsent
            ? "Sending..."
            : "Not sent"
    };

    // Registration always happens, regardless of WhatsApp consent
    patients.push(patient);

    this.reset();

    document.getElementById("selectedSessionText").textContent =
        `${currentSession} · ${getSessionName(currentSession)}`;

    // Show token and notification preview immediately
    showTokenConfirmation(patient);

    renderReception();
    renderDoctor();

    showToast("Patient registered successfully!");

    // WhatsApp is requested only when consent is checked
    if (whatsappConsent) {

        sendWhatsAppAppointment(patient);

    } else {

        updateWhatsAppStatus(
            patient,
            "Not sent",
            "WhatsApp message not sent because consent was not provided."
        );

    }
});


/* ==========================================
   DOCTOR DASHBOARD
========================================== */

function renderDoctor() {
    const sessionSelect = document.getElementById("doctorSession");

    if (!sessionSelect) return;

    const session = sessionSelect.value;
    const sessionPatients = getPatientsBySession(session);

    const queue = document.getElementById("doctorQueue");

    if (!queue) return;

    if (sessionPatients.length === 0) {
        queue.innerHTML = `
            <div class="empty-state">
                <div>♙</div>
                <h3>No Patients</h3>
                <p>No registrations for this session.</p>
            </div>
        `;

        hidePatientPanels();
        return;
    }

    queue.innerHTML = sessionPatients.map(patient => `
        <div class="patient-item ${selectedPatientId === patient.id ? "selected" : ""}"
             onclick="selectPatient(${patient.id})">

            <strong>${escapeHTML(patient.name)}</strong>

            <p>
                Token: NEOZY-${String(patient.token).padStart(3, "0")}
            </p>

            <p>Age: ${patient.age} years</p>

            <span class="status-badge ${patient.status === "Completed" ? "completed" : "waiting"}">
                ${escapeHTML(patient.status)}
            </span>
        </div>
    `).join("");

    const selectedPatient = patients.find(
        patient =>
            patient.id === selectedPatientId &&
            patient.session === session
    );

    if (selectedPatient) {
        displayPatient(selectedPatient);
    } else {
        hidePatientPanels();
    }
}


/* ==========================================
   PATIENT SELECTION
========================================== */

function selectPatient(id) {
    selectedPatientId = id;

    const patient = patients.find(p => p.id === id);

    if (!patient) return;

    displayPatient(patient);
    renderDoctor();
}

function hidePatientPanels() {
    document.getElementById("patientDetails")?.classList.add("hidden");
    document.getElementById("writingPadPanel")?.classList.add("hidden");
    document.getElementById("prescriptionDraftPanel")?.classList.add("hidden");
    document.getElementById("medicalEntry")?.classList.add("hidden");
    document.getElementById("noSelection")?.classList.remove("hidden");
}


/* ==========================================
   DISPLAY PATIENT PROFILE
========================================== */

function displayPatient(patient) {
    document.getElementById("noSelection")?.classList.add("hidden");

    document.getElementById("patientDetails")?.classList.remove("hidden");
    document.getElementById("writingPadPanel")?.classList.remove("hidden");
    document.getElementById("medicalEntry")?.classList.remove("hidden");

    document.getElementById("patientStatus").textContent = patient.status;

    document.getElementById("patientStatus").className =
        `status-badge ${patient.status === "Completed" ? "completed" : "waiting"}`;

    document.getElementById("detailsContent").innerHTML = `
        <div class="patient-info-grid">

            <div class="patient-info-item">
                <small>Patient Name</small>
                <strong>${escapeHTML(patient.name)}</strong>
            </div>

            <div class="patient-info-item">
                <small>Patient Token</small>
                <strong>NEOZY-${String(patient.token).padStart(3, "0")}</strong>
            </div>

            <div class="patient-info-item">
                <small>Age</small>
                <strong>${patient.age} Years</strong>
            </div>

            <div class="patient-info-item">
                <small>Phone Number</small>
                <strong>${escapeHTML(patient.phone)}</strong>
            </div>

            <div class="patient-info-item">
                <small>Address</small>
                <strong>${escapeHTML(patient.address)}</strong>
            </div>

            <div class="patient-info-item">
                <small>Clinic Session</small>
                <strong>${escapeHTML(patient.session)}</strong>
            </div>

        </div>
    `;

    // Previous visit history
    document.getElementById("historyContent").innerHTML =
        patient.history.length
            ? patient.history.map(record => `
                <div class="history-card">
                    <strong>${escapeHTML(record.date)}</strong>
                    <p>Diagnosis: ${escapeHTML(record.diagnosis)}</p>
                    <p>Notes: ${escapeHTML(record.notes)}</p>
                </div>
            `).join("")
            : `<p>No previous visit history available.</p>`;

    // Previous prescriptions
    document.getElementById("prescriptionHistory").innerHTML =
        patient.prescriptions.length
            ? patient.prescriptions.map(record => `
                <div class="history-card">
                    <strong>${escapeHTML(record.date)}</strong>
                    <p>${escapeHTML(record.details)}</p>
                </div>
            `).join("")
            : `<p>No previous prescriptions available.</p>`;

    // Follow-up
    document.getElementById("followupContent").innerHTML = `
        <div class="history-card">
            <strong>Next Follow-up</strong>
            <p>${escapeHTML(patient.followup)}</p>
        </div>
    `;

    // Writing pad patient information
    document.getElementById("paperPatientName").textContent = patient.name;
    document.getElementById("draftPatientName").textContent = patient.name;

    // Reset capture workflow when switching patients
    resetCaptureWorkflow();

    // Existing consultation fields
    document.getElementById("diagnosis").value = "";
    document.getElementById("doctorNotes").value = "";
    document.getElementById("prescription").value = "";
    document.getElementById("followupDate").value = "";
}


/* ==========================================
   WRITING PAD SIMULATION
========================================== */

function resetCaptureWorkflow() {
    captureState = "Ready";

    document.getElementById("padStatus").textContent = "Ready";
    document.getElementById("captureStatus").textContent =
        "Waiting for capture";

    document.getElementById("capturePreview").innerHTML = `
        <span>⌁</span>
        <p>Captured handwriting will appear here.</p>
    `;

    document.getElementById("capturedPrescription").value = "";

    document.getElementById("prescriptionDraftPanel")
        .classList.add("hidden");

    document.getElementById("draftStatus").textContent = "Draft";
}


/* START CAPTURE */

document.getElementById("startCaptureBtn").addEventListener("click", function () {
    if (!selectedPatientId) {
        showToast("Select a patient first.");
        return;
    }

    captureState = "Capturing";

    document.getElementById("padStatus").textContent = "Capturing...";
    document.getElementById("captureStatus").textContent =
        "Simulated handwriting capture in progress";

    document.getElementById("capturePreview").innerHTML = `
        <span>⌁</span>
        <p>Capturing handwriting...</p>
    `;

    showToast("Writing pad capture started.");
});


/* PAUSE CAPTURE */

document.getElementById("pauseCaptureBtn").addEventListener("click", function () {
    if (captureState !== "Capturing") {
        showToast("Start capture before pausing.");
        return;
    }

    captureState = "Paused";

    document.getElementById("padStatus").textContent = "Paused";
    document.getElementById("captureStatus").textContent =
        "Capture paused";

    showToast("Capture paused.");
});


/* FINISH CAPTURE */

document.getElementById("finishCaptureBtn").addEventListener("click", function () {
    if (!selectedPatientId) {
        showToast("Select a patient first.");
        return;
    }

    if (captureState !== "Capturing" && captureState !== "Paused") {
        showToast("Start capture first.");
        return;
    }

    const patient = patients.find(p => p.id === selectedPatientId);

    if (!patient) return;

    captureState = "Completed";

    // Fictional sample content for UI demonstration only
    const sampleDraft =
`NEOZY SMART CLINIC
Patient: ${patient.name}
Doctor: ${DOCTOR_NAME}

Sample captured prescription:
[Doctor-reviewed medicine name]
[Dosage to be entered by doctor]
[Duration to be entered by doctor]

Note: This is fictional demo text.
Doctor must verify all prescription details.`;

    document.getElementById("capturedPrescription").value = sampleDraft;

    document.getElementById("capturePreview").innerHTML = `
        <div class="captured-text-preview">
            <strong>CAPTURE COMPLETE</strong><br><br>
            Patient: ${escapeHTML(patient.name)}<br>
            Doctor: ${DOCTOR_NAME}<br><br>
            Sample handwriting converted to draft.<br>
            Waiting for doctor review.
        </div>
    `;

    document.getElementById("padStatus").textContent = "Capture Complete";
    document.getElementById("captureStatus").textContent =
        "Draft generated successfully";

    document.getElementById("prescriptionDraftPanel")
        .classList.remove("hidden");

    document.getElementById("draftPatientName").textContent = patient.name;

    showToast("Prescription draft generated.");
});


/* ==========================================
   PRESCRIPTION DRAFT REVIEW
========================================== */

document.getElementById("reviewDraftBtn").addEventListener("click", function () {
    const draft = document.getElementById("capturedPrescription").value.trim();

    if (!draft) {
        showToast("No prescription draft available.");
        return;
    }

    document.getElementById("draftStatus").textContent = "Under Review";

    showToast("Prescription draft is ready for review.");
});

document.getElementById("editDraftBtn").addEventListener("click", function () {
    const textarea = document.getElementById("capturedPrescription");

    textarea.focus();
    textarea.scrollIntoView({ behavior: "smooth", block: "center" });

    showToast("You can now edit the draft.");
});

document.getElementById("approveDraftBtn").addEventListener("click", function () {
    const patient = patients.find(p => p.id === selectedPatientId);

    if (!patient) {
        showToast("Select a patient first.");
        return;
    }

    const draft = document.getElementById("capturedPrescription").value.trim();

    if (!draft) {
        showToast("Prescription draft is empty.");
        return;
    }

    document.getElementById("draftStatus").textContent = "Approved";

    showToast("Demo prescription approved by doctor.");
});


/* ==========================================
   SAVE DOCTOR CONSULTATION
========================================== */

document.getElementById("medicalForm").addEventListener("submit", function (event) {
    event.preventDefault();

    const patient = patients.find(p => p.id === selectedPatientId);

    if (!patient) {
        showToast("Please select a patient first.");
        return;
    }

    const diagnosis = document.getElementById("diagnosis").value.trim();
    const notes = document.getElementById("doctorNotes").value.trim();
    const prescription = document.getElementById("prescription").value.trim();
    const followup = document.getElementById("followupDate").value;

    if (!diagnosis || !notes || !prescription) {
        showToast("Please complete all consultation fields.");
        return;
    }

    patient.history.push({
        date: getTodayDate(),
        diagnosis,
        notes
    });

    patient.prescriptions.push({
        date: getTodayDate(),
        details: prescription
    });

    patient.followup = followup
        ? new Date(followup + "T00:00:00").toLocaleDateString("en-IN", {
            day: "2-digit",
            month: "long",
            year: "numeric"
        })
        : "Not scheduled";

    patient.status = "Completed";

    renderReception();
    renderDoctor();
    displayPatient(patient);

    this.reset();

    showToast("Medical record saved successfully.");
});


/* ==========================================
   INITIALIZE APPLICATION
========================================== */

function initializeApp() {
    document.getElementById("selectedSessionText").textContent =
        `Morning · ${getSessionName("Morning")}`;

    document.getElementById("doctorSession").value = "Morning";

    renderReception();
    renderDoctor();

    showScreen("reception");
}

initializeApp();
