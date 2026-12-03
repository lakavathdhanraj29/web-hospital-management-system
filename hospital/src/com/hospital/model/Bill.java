package com.hospital.model;

/**
 * Represents a hospital bill and its payment details.
 */
public class Bill {
    private String id;
    private String patientId;
    private String patientName;
    private String appointmentId;
    private String billDate;
    private double consultationFee;
    private double labCharges;
    private double medicineCharges;
    private double totalAmount;
    private String paymentStatus; // Pending, Paid, Partial
    private String paymentMethod; // Cash, Card, Insurance, UPI
    private String paidDate;

    public Bill() {}

    public Bill(String id, String patientId, String patientName, String appointmentId,
                String billDate, double consultationFee, double labCharges,
                double medicineCharges, String paymentStatus, String paymentMethod, String paidDate) {
        this.id = id;
        this.patientId = patientId;
        this.patientName = patientName;
        this.appointmentId = appointmentId;
        this.billDate = billDate;
        this.consultationFee = consultationFee;
        this.labCharges = labCharges;
        this.medicineCharges = medicineCharges;
        this.totalAmount = consultationFee + labCharges + medicineCharges;
        this.paymentStatus = paymentStatus;
        this.paymentMethod = paymentMethod;
        this.paidDate = paidDate;
    }

    public void recalculateTotal() {
        this.totalAmount = consultationFee + labCharges + medicineCharges;
    }

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    public String getPatientId() { return patientId; }
    public void setPatientId(String patientId) { this.patientId = patientId; }
    public String getPatientName() { return patientName; }
    public void setPatientName(String patientName) { this.patientName = patientName; }
    public String getAppointmentId() { return appointmentId; }
    public void setAppointmentId(String appointmentId) { this.appointmentId = appointmentId; }
    public String getBillDate() { return billDate; }
    public void setBillDate(String billDate) { this.billDate = billDate; }
    public double getConsultationFee() { return consultationFee; }
    public void setConsultationFee(double consultationFee) { this.consultationFee = consultationFee; recalculateTotal(); }
    public double getLabCharges() { return labCharges; }
    public void setLabCharges(double labCharges) { this.labCharges = labCharges; recalculateTotal(); }
    public double getMedicineCharges() { return medicineCharges; }
    public void setMedicineCharges(double medicineCharges) { this.medicineCharges = medicineCharges; recalculateTotal(); }
    public double getTotalAmount() { return totalAmount; }
    public void setTotalAmount(double totalAmount) { this.totalAmount = totalAmount; }
    public String getPaymentStatus() { return paymentStatus; }
    public void setPaymentStatus(String paymentStatus) { this.paymentStatus = paymentStatus; }
    public String getPaymentMethod() { return paymentMethod; }
    public void setPaymentMethod(String paymentMethod) { this.paymentMethod = paymentMethod; }
    public String getPaidDate() { return paidDate; }
    public void setPaidDate(String paidDate) { this.paidDate = paidDate; }
}
