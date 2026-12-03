package com.hospital.store;

import com.hospital.model.*;
import com.hospital.util.JsonUtil;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.*;

/**
 * Core Hospital Management System data store built explicitly with the Java Collection Framework:
 * - HashMap: O(1) ID-based retrieval for Patients, Doctors, MedicalRecords, and Bills
 * - ArrayList: Ordered dynamic storage for Appointments, Listings, and Transaction History
 * - HashSet: Uniqueness enforcement for Patient contacts, Doctor licenses, Specializations, and Appointment slots
 */
public class HospitalDataStore {

    // 1. Patient Management Collections
    private final HashMap<String, Patient> patientMap = new HashMap<>();
    private final ArrayList<Patient> patientList = new ArrayList<>();
    private final HashSet<String> uniquePatientPhones = new HashSet<>();

    // 2. Doctor Management Collections
    private final HashMap<String, Doctor> doctorMap = new HashMap<>();
    private final ArrayList<Doctor> doctorList = new ArrayList<>();
    private final HashSet<String> uniqueDoctorLicenses = new HashSet<>();
    private final HashSet<String> specializations = new HashSet<>();

    // 3. Appointment Management Collections
    private final ArrayList<Appointment> appointmentList = new ArrayList<>();
    private final HashMap<String, Appointment> appointmentMap = new HashMap<>();
    private final HashSet<String> bookedSlots = new HashSet<>();

    // 4. Medical Records Collections (PatientID -> List of MedicalRecords)
    private final HashMap<String, ArrayList<MedicalRecord>> patientRecordsMap = new HashMap<>();
    private final HashMap<String, MedicalRecord> recordMap = new HashMap<>();
    private final ArrayList<MedicalRecord> recordList = new ArrayList<>();

    // 5. Billing Management Collections
    private final HashMap<String, Bill> billMap = new HashMap<>();
    private final ArrayList<Bill> billList = new ArrayList<>();

    // Execution trace log for the Flowchart & Java Collection Inspector
    private final LinkedList<Map<String, Object>> operationLog = new LinkedList<>();

    private int patientSeq = 1001;
    private int doctorSeq = 201;
    private int appointmentSeq = 3001;
    private int recordSeq = 4001;
    private int billSeq = 5001;

    private final Path dbPath;
    private String lastSavedAt = "Not yet saved in this session";

    public HospitalDataStore(Path dbPath) {
        this.dbPath = dbPath;
        if (Files.exists(dbPath)) {
            loadFromDisk();
        } else {
            seedInitialData();
            saveToDisk("System Initialization");
        }
    }

    // ==================== FLOWCHART & LOGGING ====================

    private void recordOp(String module, String action, String collectionUsed, String detail) {
        Map<String, Object> entry = new LinkedHashMap<>();
        entry.put("timestamp", LocalDateTime.now().format(DateTimeFormatter.ofPattern("HH:mm:ss")));
        entry.put("module", module);
        entry.put("action", action);
        entry.put("collection", collectionUsed);
        entry.put("detail", detail);
        operationLog.addFirst(entry);
        if (operationLog.size() > 30) {
            operationLog.removeLast();
        }
    }

    // ==================== PATIENT MANAGEMENT ====================

    public synchronized List<Map<String, Object>> getAllPatients() {
        List<Map<String, Object>> out = new ArrayList<>();
        for (Patient p : patientList) out.add(patientToMap(p));
        return out;
    }

    public synchronized Map<String, Object> addPatient(Map<String, Object> body) {
        String name = JsonUtil.str(body, "name");
        String phone = JsonUtil.str(body, "phone");
        if (name.isEmpty() || phone.isEmpty()) {
            throw new IllegalArgumentException("Patient name and phone are required.");
        }
        if (uniquePatientPhones.contains(phone)) {
            throw new IllegalStateException("Duplicate phone detected by HashSet<String>: " + phone);
        }

        String id = "P-" + (++patientSeq);
        Patient p = new Patient(
                id,
                name,
                JsonUtil.integer(body, "age", 30),
                orDefault(JsonUtil.str(body, "gender"), "Other"),
                orDefault(JsonUtil.str(body, "bloodGroup"), "O+"),
                phone,
                orDefault(JsonUtil.str(body, "email"), "patient" + patientSeq + "@careplus.org"),
                orDefault(JsonUtil.str(body, "address"), "General Ward"),
                LocalDate.now().toString()
        );

        patientMap.put(id, p);
        patientList.add(p);
        uniquePatientPhones.add(phone);
        patientRecordsMap.putIfAbsent(id, new ArrayList<>());

        recordOp("Patient Management", "Add Patient",
                "HashMap.put() + ArrayList.add() + HashSet.add()",
                "Registered " + id + " (" + name + ")");
        saveToDisk("Auto-Save after Add Patient");
        return patientToMap(p);
    }

    public synchronized Map<String, Object> updatePatient(String id, Map<String, Object> body) {
        Patient p = patientMap.get(id);
        if (p == null) throw new NoSuchElementException("Patient not found in HashMap: " + id);

        String newPhone = JsonUtil.str(body, "phone");
        if (!newPhone.isEmpty() && !newPhone.equals(p.getPhone())) {
            if (uniquePatientPhones.contains(newPhone)) {
                throw new IllegalStateException("Phone already exists in HashSet: " + newPhone);
            }
            uniquePatientPhones.remove(p.getPhone());
            uniquePatientPhones.add(newPhone);
            p.setPhone(newPhone);
        }
        if (!JsonUtil.str(body, "name").isEmpty()) p.setName(JsonUtil.str(body, "name"));
        if (body.containsKey("age")) p.setAge(JsonUtil.integer(body, "age", p.getAge()));
        if (!JsonUtil.str(body, "gender").isEmpty()) p.setGender(JsonUtil.str(body, "gender"));
        if (!JsonUtil.str(body, "bloodGroup").isEmpty()) p.setBloodGroup(JsonUtil.str(body, "bloodGroup"));
        if (!JsonUtil.str(body, "email").isEmpty()) p.setEmail(JsonUtil.str(body, "email"));
        if (!JsonUtil.str(body, "address").isEmpty()) p.setAddress(JsonUtil.str(body, "address"));

        recordOp("Patient Management", "Update Patient",
                "HashMap.get() + HashSet uniqueness check",
                "Updated " + id + " (" + p.getName() + ")");
        saveToDisk("Auto-Save after Update Patient");
        return patientToMap(p);
    }

    public synchronized void deletePatient(String id) {
        Patient removed = patientMap.remove(id);
        if (removed == null) throw new NoSuchElementException("Patient not found: " + id);

        patientList.removeIf(p -> p.getId().equals(id));
        uniquePatientPhones.remove(removed.getPhone());
        patientRecordsMap.remove(id);

        recordOp("Patient Management", "Delete Patient",
                "HashMap.remove() + ArrayList.removeIf() + HashSet.remove()",
                "Removed " + id + " (" + removed.getName() + ")");
        saveToDisk("Auto-Save after Delete Patient");
    }

    // ==================== DOCTOR MANAGEMENT ====================

    public synchronized List<Map<String, Object>> getAllDoctors() {
        List<Map<String, Object>> out = new ArrayList<>();
        for (Doctor d : doctorList) out.add(doctorToMap(d));
        return out;
    }

    public synchronized Map<String, Object> addDoctor(Map<String, Object> body) {
        String name = JsonUtil.str(body, "name");
        String spec = JsonUtil.str(body, "specialization");
        String license = JsonUtil.str(body, "licenseNumber");
        if (name.isEmpty() || spec.isEmpty() || license.isEmpty()) {
            throw new IllegalArgumentException("Doctor name, specialization, and license number are required.");
        }
        if (uniqueDoctorLicenses.contains(license)) {
            throw new IllegalStateException("Duplicate medical license blocked by HashSet<String>: " + license);
        }

        String id = "D-" + (++doctorSeq);
        Doctor d = new Doctor(
                id,
                name,
                spec,
                license,
                orDefault(JsonUtil.str(body, "phone"), "+1-555-0200"),
                orDefault(JsonUtil.str(body, "email"), "dr." + doctorSeq + "@careplus.org"),
                orDefault(JsonUtil.str(body, "scheduleDays"), "Mon - Fri"),
                JsonUtil.dbl(body, "consultationFee", 120.0),
                orDefault(JsonUtil.str(body, "status"), "Available")
        );

        doctorMap.put(id, d);
        doctorList.add(d);
        uniqueDoctorLicenses.add(license);
        specializations.add(spec);

        recordOp("Doctor Management", "Add Doctor",
                "HashMap.put() + ArrayList.add() + HashSet.add()",
                "Added " + id + " (" + name + ", " + spec + ")");
        saveToDisk("Auto-Save after Add Doctor");
        return doctorToMap(d);
    }

    public synchronized Map<String, Object> updateDoctor(String id, Map<String, Object> body) {
        Doctor d = doctorMap.get(id);
        if (d == null) throw new NoSuchElementException("Doctor not found in HashMap: " + id);

        String newLicense = JsonUtil.str(body, "licenseNumber");
        if (!newLicense.isEmpty() && !newLicense.equals(d.getLicenseNumber())) {
            if (uniqueDoctorLicenses.contains(newLicense)) {
                throw new IllegalStateException("License already registered in HashSet: " + newLicense);
            }
            uniqueDoctorLicenses.remove(d.getLicenseNumber());
            uniqueDoctorLicenses.add(newLicense);
            d.setLicenseNumber(newLicense);
        }
        if (!JsonUtil.str(body, "name").isEmpty()) d.setName(JsonUtil.str(body, "name"));
        if (!JsonUtil.str(body, "specialization").isEmpty()) {
            d.setSpecialization(JsonUtil.str(body, "specialization"));
            specializations.add(d.getSpecialization());
        }
        if (!JsonUtil.str(body, "phone").isEmpty()) d.setPhone(JsonUtil.str(body, "phone"));
        if (!JsonUtil.str(body, "email").isEmpty()) d.setEmail(JsonUtil.str(body, "email"));
        if (!JsonUtil.str(body, "scheduleDays").isEmpty()) d.setScheduleDays(JsonUtil.str(body, "scheduleDays"));
        if (body.containsKey("consultationFee")) d.setConsultationFee(JsonUtil.dbl(body, "consultationFee", d.getConsultationFee()));
        if (!JsonUtil.str(body, "status").isEmpty()) d.setStatus(JsonUtil.str(body, "status"));

        rebuildSpecializationsSet();

        recordOp("Doctor Management", "Update Doctor",
                "HashMap.get() + HashSet<String> update",
                "Updated " + id + " (" + d.getName() + ")");
        saveToDisk("Auto-Save after Update Doctor");
        return doctorToMap(d);
    }

    public synchronized void deleteDoctor(String id) {
        Doctor removed = doctorMap.remove(id);
        if (removed == null) throw new NoSuchElementException("Doctor not found: " + id);

        doctorList.removeIf(d -> d.getId().equals(id));
        uniqueDoctorLicenses.remove(removed.getLicenseNumber());
        rebuildSpecializationsSet();

        recordOp("Doctor Management", "Delete Doctor",
                "HashMap.remove() + ArrayList.removeIf() + HashSet.remove()",
                "Removed " + id + " (" + removed.getName() + ")");
        saveToDisk("Auto-Save after Delete Doctor");
    }

    private void rebuildSpecializationsSet() {
        specializations.clear();
        for (Doctor d : doctorList) specializations.add(d.getSpecialization());
    }

    // ==================== APPOINTMENT MANAGEMENT ====================

    public synchronized List<Map<String, Object>> getAllAppointments() {
        List<Map<String, Object>> out = new ArrayList<>();
        for (Appointment a : appointmentList) out.add(appointmentToMap(a));
        return out;
    }

    public synchronized Map<String, Object> bookAppointment(Map<String, Object> body) {
        String patientId = JsonUtil.str(body, "patientId");
        String doctorId = JsonUtil.str(body, "doctorId");
        String date = JsonUtil.str(body, "date");
        String timeSlot = JsonUtil.str(body, "timeSlot");

        Patient p = patientMap.get(patientId);
        Doctor d = doctorMap.get(doctorId);
        if (p == null) throw new IllegalArgumentException("Valid Patient ID required (HashMap lookup failed).");
        if (d == null) throw new IllegalArgumentException("Valid Doctor ID required (HashMap lookup failed).");
        if (date.isEmpty() || timeSlot.isEmpty()) {
            throw new IllegalArgumentException("Date and time slot are required.");
        }

        String slotKey = doctorId + "|" + date + "|" + timeSlot;
        if (bookedSlots.contains(slotKey)) {
            throw new IllegalStateException("Time slot conflict detected by HashSet<String>: " + d.getName() + " at " + date + " " + timeSlot);
        }

        String id = "A-" + (++appointmentSeq);
        Appointment a = new Appointment(
                id,
                p.getId(),
                p.getName(),
                d.getId(),
                d.getName(),
                d.getSpecialization(),
                date,
                timeSlot,
                orDefault(JsonUtil.str(body, "reason"), "General Consultation"),
                "Scheduled"
        );

        appointmentList.add(a);
        appointmentMap.put(id, a);
        bookedSlots.add(slotKey);

        recordOp("Appointment Management", "Book Appointment",
                "HashMap.get() + HashSet.contains/add() + ArrayList.add()",
                "Booked " + id + " for " + p.getName() + " with " + d.getName());
        saveToDisk("Auto-Save after Book Appointment");
        return appointmentToMap(a);
    }

    public synchronized Map<String, Object> cancelAppointment(String id) {
        Appointment a = appointmentMap.get(id);
        if (a == null) throw new NoSuchElementException("Appointment not found: " + id);

        if ("Cancelled".equalsIgnoreCase(a.getStatus())) {
            return appointmentToMap(a);
        }
        a.setStatus("Cancelled");
        bookedSlots.remove(a.slotKey());

        recordOp("Appointment Management", "Cancel Appointment",
                "HashMap.get() + HashSet.remove() slot release",
                "Cancelled " + id + " and freed slot " + a.getDate() + " " + a.getTimeSlot());
        saveToDisk("Auto-Save after Cancel Appointment");
        return appointmentToMap(a);
    }

    // ==================== MEDICAL RECORDS ====================

    public synchronized List<Map<String, Object>> getAllRecords() {
        List<Map<String, Object>> out = new ArrayList<>();
        for (MedicalRecord r : recordList) out.add(recordToMap(r));
        return out;
    }

    public synchronized Map<String, Object> addRecord(Map<String, Object> body) {
        String patientId = JsonUtil.str(body, "patientId");
        String doctorId = JsonUtil.str(body, "doctorId");
        String diagnosis = JsonUtil.str(body, "diagnosis");
        Patient p = patientMap.get(patientId);
        Doctor d = doctorMap.get(doctorId);
        if (p == null || d == null || diagnosis.isEmpty()) {
            throw new IllegalArgumentException("Valid Patient, Doctor, and Diagnosis are required.");
        }

        String id = "MR-" + (++recordSeq);
        MedicalRecord r = new MedicalRecord(
                id,
                p.getId(),
                p.getName(),
                d.getId(),
                d.getName(),
                orDefault(JsonUtil.str(body, "visitDate"), LocalDate.now().toString()),
                diagnosis,
                orDefault(JsonUtil.str(body, "prescription"), "Standard Care"),
                orDefault(JsonUtil.str(body, "notes"), "Follow up in 2 weeks.")
        );

        recordMap.put(id, r);
        recordList.add(r);
        patientRecordsMap.computeIfAbsent(p.getId(), k -> new ArrayList<>()).add(r);

        recordOp("Medical Records", "Add Record",
                "HashMap<String, ArrayList<MedicalRecord>>.computeIfAbsent().add()",
                "Added record " + id + " for " + p.getName());
        saveToDisk("Auto-Save after Add Record");
        return recordToMap(r);
    }

    public synchronized Map<String, Object> updateRecord(String id, Map<String, Object> body) {
        MedicalRecord r = recordMap.get(id);
        if (r == null) throw new NoSuchElementException("Medical record not found: " + id);

        if (!JsonUtil.str(body, "diagnosis").isEmpty()) r.setDiagnosis(JsonUtil.str(body, "diagnosis"));
        if (!JsonUtil.str(body, "prescription").isEmpty()) r.setPrescription(JsonUtil.str(body, "prescription"));
        if (!JsonUtil.str(body, "notes").isEmpty()) r.setNotes(JsonUtil.str(body, "notes"));
        if (!JsonUtil.str(body, "visitDate").isEmpty()) r.setVisitDate(JsonUtil.str(body, "visitDate"));

        recordOp("Medical Records", "Update Record",
                "HashMap.get() in-place record update",
                "Updated medical record " + id);
        saveToDisk("Auto-Save after Update Record");
        return recordToMap(r);
    }

    public synchronized void deleteRecord(String id) {
        MedicalRecord removed = recordMap.remove(id);
        if (removed == null) throw new NoSuchElementException("Medical record not found: " + id);

        recordList.removeIf(r -> r.getId().equals(id));
        ArrayList<MedicalRecord> pList = patientRecordsMap.get(removed.getPatientId());
        if (pList != null) pList.removeIf(r -> r.getId().equals(id));

        recordOp("Medical Records", "Delete Record",
                "HashMap.remove() + nested ArrayList.removeIf()",
                "Deleted record " + id);
        saveToDisk("Auto-Save after Delete Record");
    }

    // ==================== BILLING MANAGEMENT ====================

    public synchronized List<Map<String, Object>> getAllBills() {
        List<Map<String, Object>> out = new ArrayList<>();
        for (Bill b : billList) out.add(billToMap(b));
        return out;
    }

    public synchronized Map<String, Object> generateBill(Map<String, Object> body) {
        String patientId = JsonUtil.str(body, "patientId");
        Patient p = patientMap.get(patientId);
        if (p == null) throw new IllegalArgumentException("Valid Patient ID required.");

        String id = "INV-" + (++billSeq);
        String status = orDefault(JsonUtil.str(body, "paymentStatus"), "Pending");
        String method = orDefault(JsonUtil.str(body, "paymentMethod"), "Card");
        String paidDate = "Paid".equalsIgnoreCase(status) ? LocalDate.now().toString() : "";

        Bill b = new Bill(
                id,
                p.getId(),
                p.getName(),
                orDefault(JsonUtil.str(body, "appointmentId"), "-"),
                LocalDate.now().toString(),
                JsonUtil.dbl(body, "consultationFee", 120.0),
                JsonUtil.dbl(body, "labCharges", 45.0),
                JsonUtil.dbl(body, "medicineCharges", 30.0),
                status,
                method,
                paidDate
        );

        billMap.put(id, b);
        billList.add(b);

        recordOp("Billing Management", "Generate Bill",
                "HashMap.put() + ArrayList.add()",
                "Generated " + id + " ($" + String.format("%.2f", b.getTotalAmount()) + ") for " + p.getName());
        saveToDisk("Auto-Save after Generate Bill");
        return billToMap(b);
    }

    public synchronized Map<String, Object> updateBillPayment(String id, Map<String, Object> body) {
        Bill b = billMap.get(id);
        if (b == null) throw new NoSuchElementException("Bill not found: " + id);

        String status = orDefault(JsonUtil.str(body, "paymentStatus"), "Paid");
        String method = orDefault(JsonUtil.str(body, "paymentMethod"), b.getPaymentMethod());
        b.setPaymentStatus(status);
        b.setPaymentMethod(method);
        if ("Paid".equalsIgnoreCase(status) && b.getPaidDate().isEmpty()) {
            b.setPaidDate(LocalDate.now().toString());
        }

        recordOp("Billing Management", "Payment Details Update",
                "HashMap.get() payment settlement",
                "Updated " + id + " to " + status + " via " + method);
        saveToDisk("Auto-Save after Payment Update");
        return billToMap(b);
    }

    // ==================== REPORTS & COLLECTION INSPECTOR ====================

    public synchronized Map<String, Object> getReports() {
        Map<String, Object> reports = new LinkedHashMap<>();

        // Blood group distribution using HashMap<String, Integer>
        HashMap<String, Integer> bloodGroupCounts = new HashMap<>();
        for (Patient p : patientList) {
            bloodGroupCounts.merge(p.getBloodGroup(), 1, Integer::sum);
        }

        // Doctor specialization counts using HashMap<String, Integer>
        HashMap<String, Integer> specializationCounts = new HashMap<>();
        for (Doctor d : doctorList) {
            specializationCounts.merge(d.getSpecialization(), 1, Integer::sum);
        }

        // Appointment status counts
        HashMap<String, Integer> appointmentStatusCounts = new HashMap<>();
        for (Appointment a : appointmentList) {
            appointmentStatusCounts.merge(a.getStatus(), 1, Integer::sum);
        }

        double totalBilled = 0;
        double totalCollected = 0;
        for (Bill b : billList) {
            totalBilled += b.getTotalAmount();
            if ("Paid".equalsIgnoreCase(b.getPaymentStatus())) {
                totalCollected += b.getTotalAmount();
            }
        }

        Map<String, Object> summary = new LinkedHashMap<>();
        summary.put("totalPatients", patientList.size());
        summary.put("totalDoctors", doctorList.size());
        summary.put("totalSpecializations", specializations.size());
        summary.put("totalAppointments", appointmentList.size());
        summary.put("activeAppointments", appointmentStatusCounts.getOrDefault("Scheduled", 0));
        summary.put("totalRecords", recordList.size());
        summary.put("totalBills", billList.size());
        summary.put("totalBilled", Math.round(totalBilled * 100.0) / 100.0);
        summary.put("totalCollected", Math.round(totalCollected * 100.0) / 100.0);

        reports.put("summary", summary);
        reports.put("bloodGroupBreakdown", bloodGroupCounts);
        reports.put("specializationBreakdown", specializationCounts);
        reports.put("appointmentStatusBreakdown", appointmentStatusCounts);
        reports.put("patientReport", getAllPatients());
        reports.put("doctorReport", getAllDoctors());
        reports.put("appointmentReport", getAllAppointments());

        return reports;
    }

    public synchronized Map<String, Object> getCollectionsSnapshot() {
        Map<String, Object> snap = new LinkedHashMap<>();

        List<Map<String, Object>> structures = new ArrayList<>();
        structures.add(collectionCard(
                "HashMap<String, Patient>",
                "O(1) average lookup",
                "Patient Management",
                patientMap.size(),
                new ArrayList<>(patientMap.keySet()),
                "patientMap.get(patientId) -> Instant Patient retrieval by ID"
        ));
        structures.add(collectionCard(
                "HashSet<String> (Phones)",
                "O(1) uniqueness check",
                "Patient Management",
                uniquePatientPhones.size(),
                new ArrayList<>(uniquePatientPhones),
                "uniquePatientPhones.add(phone) -> Prevents duplicate registrations"
        ));
        structures.add(collectionCard(
                "HashMap<String, Doctor>",
                "O(1) average lookup",
                "Doctor Management",
                doctorMap.size(),
                new ArrayList<>(doctorMap.keySet()),
                "doctorMap.get(doctorId) -> Instant Doctor profile & fee lookup"
        ));
        structures.add(collectionCard(
                "HashSet<String> (Specializations)",
                "O(1) distinct set",
                "Doctor Management",
                specializations.size(),
                new ArrayList<>(specializations),
                "specializations.add(spec) -> Maintains deduplicated department list"
        ));
        structures.add(collectionCard(
                "ArrayList<Appointment>",
                "O(1) append / indexed",
                "Appointment Management",
                appointmentList.size(),
                appointmentList.stream().map(a -> a.getId() + " (" + a.getStatus() + ")").toList(),
                "appointmentList.add(appt) -> Chronological appointment queue"
        ));
        structures.add(collectionCard(
                "HashSet<String> (Booked Slots)",
                "O(1) conflict guard",
                "Appointment Management",
                bookedSlots.size(),
                new ArrayList<>(bookedSlots),
                "bookedSlots.contains(doctorId|date|slot) -> Zero double-booking"
        ));
        structures.add(collectionCard(
                "HashMap<String, ArrayList<MedicalRecord>>",
                "O(1) bucket lookup",
                "Medical Records",
                patientRecordsMap.size(),
                patientRecordsMap.entrySet().stream()
                        .map(e -> e.getKey() + " -> " + e.getValue().size() + " record(s)").toList(),
                "patientRecordsMap.computeIfAbsent(pid, k -> new ArrayList<>())"
        ));
        structures.add(collectionCard(
                "HashMap<String, Bill>",
                "O(1) invoice lookup",
                "Billing Management",
                billMap.size(),
                new ArrayList<>(billMap.keySet()),
                "billMap.get(billId) -> Fast invoice verification & payment update"
        ));

        snap.put("structures", structures);
        snap.put("operations", new ArrayList<>(operationLog));
        snap.put("lastSavedAt", lastSavedAt);
        snap.put("dbFile", dbPath.toString());
        return snap;
    }

    private Map<String, Object> collectionCard(String name, String complexity, String module,
                                               int size, List<String> sampleItems, String usage) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("name", name);
        m.put("complexity", complexity);
        m.put("module", module);
        m.put("size", size);
        m.put("items", sampleItems.size() > 8 ? sampleItems.subList(0, 8) : sampleItems);
        m.put("usage", usage);
        return m;
    }

    // ==================== DATABASE PERSISTENCE (UPDATE DATABASE) ====================

    public synchronized Map<String, Object> saveToDisk(String reason) {
        try {
            if (dbPath.getParent() != null) {
                Files.createDirectories(dbPath.getParent());
            }
            Map<String, Object> root = new LinkedHashMap<>();
            root.put("lastSavedAt", LocalDateTime.now().format(DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss")));
            root.put("patients", getAllPatients());
            root.put("doctors", getAllDoctors());
            root.put("appointments", getAllAppointments());
            root.put("records", getAllRecords());
            root.put("bills", getAllBills());

            Files.writeString(dbPath, JsonUtil.toJson(root), StandardCharsets.UTF_8);
            lastSavedAt = String.valueOf(root.get("lastSavedAt"));

            if (!"System Initialization".equals(reason) && !reason.startsWith("Auto-Save")) {
                recordOp("Update Database", "Save All Changes",
                        "Serialized Java Collections -> JSON Snapshot",
                        reason + " (" + dbPath.getFileName() + ")");
            }
        } catch (IOException e) {
            throw new RuntimeException("Failed to persist database: " + e.getMessage(), e);
        }

        Map<String, Object> res = new LinkedHashMap<>();
        res.put("saved", true);
        res.put("lastSavedAt", lastSavedAt);
        res.put("file", dbPath.toString());
        return res;
    }

    private void clearCollections() {
        patientMap.clear();
        patientList.clear();
        uniquePatientPhones.clear();
        doctorMap.clear();
        doctorList.clear();
        uniqueDoctorLicenses.clear();
        specializations.clear();
        appointmentList.clear();
        appointmentMap.clear();
        bookedSlots.clear();
        patientRecordsMap.clear();
        recordMap.clear();
        recordList.clear();
        billMap.clear();
        billList.clear();
    }

    public synchronized Map<String, Object> importSnapshot(Map<String, Object> root) {
        clearCollections();
        patientSeq = 1000;
        doctorSeq = 200;
        appointmentSeq = 3000;
        recordSeq = 4000;
        billSeq = 5000;
        hydrateFromMap(root, "Firebase Cloud Sync", "Imported from Firestore");
        saveToDisk("Auto-Save after Firebase Import");
        return getReports();
    }

    private void loadFromDisk() {
        try {
            String raw = Files.readString(dbPath, StandardCharsets.UTF_8);
            Map<String, Object> root = JsonUtil.parseObject(raw);
            hydrateFromMap(root, "System Startup", "Load Database");
        } catch (Exception e) {
            seedInitialData();
        }
    }

    @SuppressWarnings("unchecked")
    private void hydrateFromMap(Map<String, Object> root, String moduleLabel, String actionLabel) {
        String saved = JsonUtil.str(root, "lastSavedAt");
        if (!saved.isEmpty()) lastSavedAt = saved;

        List<Object> pArr = (List<Object>) root.getOrDefault("patients", List.of());
        for (Object o : pArr) {
            Map<String, Object> m = (Map<String, Object>) o;
            Patient p = new Patient(
                    JsonUtil.str(m, "id"), JsonUtil.str(m, "name"), JsonUtil.integer(m, "age", 30),
                    JsonUtil.str(m, "gender"), JsonUtil.str(m, "bloodGroup"), JsonUtil.str(m, "phone"),
                    JsonUtil.str(m, "email"), JsonUtil.str(m, "address"), JsonUtil.str(m, "registeredDate")
            );
            patientMap.put(p.getId(), p);
            patientList.add(p);
            uniquePatientPhones.add(p.getPhone());
            patientRecordsMap.putIfAbsent(p.getId(), new ArrayList<>());
            patientSeq = Math.max(patientSeq, extractSeq(p.getId(), 1000));
        }

        List<Object> dArr = (List<Object>) root.getOrDefault("doctors", List.of());
        for (Object o : dArr) {
            Map<String, Object> m = (Map<String, Object>) o;
            Doctor d = new Doctor(
                    JsonUtil.str(m, "id"), JsonUtil.str(m, "name"), JsonUtil.str(m, "specialization"),
                    JsonUtil.str(m, "licenseNumber"), JsonUtil.str(m, "phone"), JsonUtil.str(m, "email"),
                    JsonUtil.str(m, "scheduleDays"), JsonUtil.dbl(m, "consultationFee", 120.0),
                    JsonUtil.str(m, "status")
            );
            doctorMap.put(d.getId(), d);
            doctorList.add(d);
            uniqueDoctorLicenses.add(d.getLicenseNumber());
            specializations.add(d.getSpecialization());
            doctorSeq = Math.max(doctorSeq, extractSeq(d.getId(), 200));
        }

        List<Object> aArr = (List<Object>) root.getOrDefault("appointments", List.of());
        for (Object o : aArr) {
            Map<String, Object> m = (Map<String, Object>) o;
            Appointment a = new Appointment(
                    JsonUtil.str(m, "id"), JsonUtil.str(m, "patientId"), JsonUtil.str(m, "patientName"),
                    JsonUtil.str(m, "doctorId"), JsonUtil.str(m, "doctorName"), JsonUtil.str(m, "department"),
                    JsonUtil.str(m, "date"), JsonUtil.str(m, "timeSlot"), JsonUtil.str(m, "reason"),
                    JsonUtil.str(m, "status")
            );
            appointmentList.add(a);
            appointmentMap.put(a.getId(), a);
            if (!"Cancelled".equalsIgnoreCase(a.getStatus())) {
                bookedSlots.add(a.slotKey());
            }
            appointmentSeq = Math.max(appointmentSeq, extractSeq(a.getId(), 3000));
        }

        List<Object> rArr = (List<Object>) root.getOrDefault("records", List.of());
        for (Object o : rArr) {
            Map<String, Object> m = (Map<String, Object>) o;
            MedicalRecord r = new MedicalRecord(
                    JsonUtil.str(m, "id"), JsonUtil.str(m, "patientId"), JsonUtil.str(m, "patientName"),
                    JsonUtil.str(m, "doctorId"), JsonUtil.str(m, "doctorName"), JsonUtil.str(m, "visitDate"),
                    JsonUtil.str(m, "diagnosis"), JsonUtil.str(m, "prescription"), JsonUtil.str(m, "notes")
            );
            recordMap.put(r.getId(), r);
            recordList.add(r);
            patientRecordsMap.computeIfAbsent(r.getPatientId(), k -> new ArrayList<>()).add(r);
            recordSeq = Math.max(recordSeq, extractSeq(r.getId(), 4000));
        }

        List<Object> bArr = (List<Object>) root.getOrDefault("bills", List.of());
        for (Object o : bArr) {
            Map<String, Object> m = (Map<String, Object>) o;
            Bill b = new Bill(
                    JsonUtil.str(m, "id"), JsonUtil.str(m, "patientId"), JsonUtil.str(m, "patientName"),
                    JsonUtil.str(m, "appointmentId"), JsonUtil.str(m, "billDate"),
                    JsonUtil.dbl(m, "consultationFee", 0), JsonUtil.dbl(m, "labCharges", 0),
                    JsonUtil.dbl(m, "medicineCharges", 0), JsonUtil.str(m, "paymentStatus"),
                    JsonUtil.str(m, "paymentMethod"), JsonUtil.str(m, "paidDate")
            );
            billMap.put(b.getId(), b);
            billList.add(b);
            billSeq = Math.max(billSeq, extractSeq(b.getId(), 5000));
        }

        recordOp(moduleLabel, actionLabel,
                "Restored HashMap + ArrayList + HashSet",
                "Loaded " + patientList.size() + " patients, " + doctorList.size() + " doctors, " + appointmentList.size() + " appointments");
    }

    private int extractSeq(String id, int fallback) {
        int dash = id.indexOf('-');
        if (dash >= 0) {
            try { return Integer.parseInt(id.substring(dash + 1)); } catch (NumberFormatException ignored) {}
        }
        return fallback;
    }

    private void seedInitialData() {
        List<Patient> seedPatients = List.of(
                new Patient("P-1001", "Aarav Sharma", 34, "Male", "O+", "555-0141", "aarav.sharma@mail.com", "42 Maple Ave, Suite 4B", "2026-11-18"),
                new Patient("P-1002", "Elena Rostova", 28, "Female", "A+", "555-0142", "elena.rostova@mail.com", "118 Oakridge Rd", "2026-11-22"),
                new Patient("P-1003", "Marcus Vance", 52, "Male", "B-", "555-0143", "marcus.vance@mail.com", "709 Pinecrest Blvd", "2026-11-28"),
                new Patient("P-1004", "Priya Nair", 41, "Female", "AB+", "555-0144", "priya.nair@mail.com", "19 Cedar Court", "2026-12-01")
        );
        for (Patient p : seedPatients) {
            patientMap.put(p.getId(), p);
            patientList.add(p);
            uniquePatientPhones.add(p.getPhone());
            patientRecordsMap.put(p.getId(), new ArrayList<>());
        }

        List<Doctor> seedDoctors = List.of(
                new Doctor("D-201", "Dr. Maya Lin", "Cardiology", "MED-88412", "555-0201", "maya.lin@careplus.org", "Mon, Wed, Fri", 180.0, "Available"),
                new Doctor("D-202", "Dr. Julian Brooks", "Neurology", "MED-77309", "555-0202", "julian.brooks@careplus.org", "Tue, Thu, Sat", 210.0, "Available"),
                new Doctor("D-203", "Dr. Sofia Alverez", "Pediatrics", "MED-66215", "555-0203", "sofia.alverez@careplus.org", "Mon - Fri", 130.0, "Available"),
                new Doctor("D-204", "Dr. Rohan Kapoor", "Orthopedics", "MED-55901", "555-0204", "rohan.kapoor@careplus.org", "Mon, Tue, Thu", 160.0, "In Surgery")
        );
        for (Doctor d : seedDoctors) {
            doctorMap.put(d.getId(), d);
            doctorList.add(d);
            uniqueDoctorLicenses.add(d.getLicenseNumber());
            specializations.add(d.getSpecialization());
        }

        List<Appointment> seedAppts = List.of(
                new Appointment("A-3001", "P-1001", "Aarav Sharma", "D-201", "Dr. Maya Lin", "Cardiology", "2026-12-03", "09:30 AM", "Annual ECG & Blood Pressure Review", "Scheduled"),
                new Appointment("A-3002", "P-1002", "Elena Rostova", "D-202", "Dr. Julian Brooks", "Neurology", "2026-12-03", "11:00 AM", "Recurring Migraine Evaluation", "Scheduled"),
                new Appointment("A-3003", "P-1003", "Marcus Vance", "D-204", "Dr. Rohan Kapoor", "Orthopedics", "2026-12-04", "02:00 PM", "Knee Arthroscopy Follow-up", "Completed")
        );
        for (Appointment a : seedAppts) {
            appointmentList.add(a);
            appointmentMap.put(a.getId(), a);
            if (!"Cancelled".equalsIgnoreCase(a.getStatus())) bookedSlots.add(a.slotKey());
        }

        List<MedicalRecord> seedRecords = List.of(
                new MedicalRecord("MR-4001", "P-1001", "Aarav Sharma", "D-201", "Dr. Maya Lin", "2026-11-18", "Mild Hypertension (Stage 1)", "Lisinopril 10mg daily", "Low-sodium diet advised; recheck BP in 30 days."),
                new MedicalRecord("MR-4002", "P-1003", "Marcus Vance", "D-204", "Dr. Rohan Kapoor", "2026-11-28", "Medial Meniscus Sprain", "Ibuprofen 400mg PRN + Physiotherapy", "Avoid high-impact running for 4 weeks.")
        );
        for (MedicalRecord r : seedRecords) {
            recordMap.put(r.getId(), r);
            recordList.add(r);
            patientRecordsMap.computeIfAbsent(r.getPatientId(), k -> new ArrayList<>()).add(r);
        }

        List<Bill> seedBills = List.of(
                new Bill("INV-5001", "P-1001", "Aarav Sharma", "A-3001", "2026-11-18", 180.0, 65.0, 25.0, "Paid", "Card", "2026-11-18"),
                new Bill("INV-5002", "P-1002", "Elena Rostova", "A-3002", "2026-12-01", 210.0, 120.0, 40.0, "Pending", "Insurance", "")
        );
        for (Bill b : seedBills) {
            billMap.put(b.getId(), b);
            billList.add(b);
        }

        patientSeq = 1004;
        doctorSeq = 204;
        appointmentSeq = 3003;
        recordSeq = 4002;
        billSeq = 5002;

        recordOp("System Startup", "Seed Collections",
                "HashMap + ArrayList + HashSet",
                "Initialized 4 patients, 4 doctors, 3 appointments, 2 records, 2 bills");
    }

    // ==================== MAPPERS ====================

    private Map<String, Object> patientToMap(Patient p) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", p.getId());
        m.put("name", p.getName());
        m.put("age", p.getAge());
        m.put("gender", p.getGender());
        m.put("bloodGroup", p.getBloodGroup());
        m.put("phone", p.getPhone());
        m.put("email", p.getEmail());
        m.put("address", p.getAddress());
        m.put("registeredDate", p.getRegisteredDate());
        return m;
    }

    private Map<String, Object> doctorToMap(Doctor d) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", d.getId());
        m.put("name", d.getName());
        m.put("specialization", d.getSpecialization());
        m.put("licenseNumber", d.getLicenseNumber());
        m.put("phone", d.getPhone());
        m.put("email", d.getEmail());
        m.put("scheduleDays", d.getScheduleDays());
        m.put("consultationFee", d.getConsultationFee());
        m.put("status", d.getStatus());
        return m;
    }

    private Map<String, Object> appointmentToMap(Appointment a) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", a.getId());
        m.put("patientId", a.getPatientId());
        m.put("patientName", a.getPatientName());
        m.put("doctorId", a.getDoctorId());
        m.put("doctorName", a.getDoctorName());
        m.put("department", a.getDepartment());
        m.put("date", a.getDate());
        m.put("timeSlot", a.getTimeSlot());
        m.put("reason", a.getReason());
        m.put("status", a.getStatus());
        return m;
    }

    private Map<String, Object> recordToMap(MedicalRecord r) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", r.getId());
        m.put("patientId", r.getPatientId());
        m.put("patientName", r.getPatientName());
        m.put("doctorId", r.getDoctorId());
        m.put("doctorName", r.getDoctorName());
        m.put("visitDate", r.getVisitDate());
        m.put("diagnosis", r.getDiagnosis());
        m.put("prescription", r.getPrescription());
        m.put("notes", r.getNotes());
        return m;
    }

    private Map<String, Object> billToMap(Bill b) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", b.getId());
        m.put("patientId", b.getPatientId());
        m.put("patientName", b.getPatientName());
        m.put("appointmentId", b.getAppointmentId());
        m.put("billDate", b.getBillDate());
        m.put("consultationFee", b.getConsultationFee());
        m.put("labCharges", b.getLabCharges());
        m.put("medicineCharges", b.getMedicineCharges());
        m.put("totalAmount", b.getTotalAmount());
        m.put("paymentStatus", b.getPaymentStatus());
        m.put("paymentMethod", b.getPaymentMethod());
        m.put("paidDate", b.getPaidDate());
        return m;
    }

    private String orDefault(String val, String def) {
        return val == null || val.isBlank() ? def : val;
    }
}
