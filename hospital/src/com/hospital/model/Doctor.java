package com.hospital.model;

/**
 * Represents a doctor in the Hospital Management System.
 */
public class Doctor {
    private String id;
    private String name;
    private String specialization;
    private String licenseNumber;
    private String phone;
    private String email;
    private String scheduleDays;
    private double consultationFee;
    private String status; // Available, On Leave, In Surgery

    public Doctor() {}

    public Doctor(String id, String name, String specialization, String licenseNumber,
                  String phone, String email, String scheduleDays, double consultationFee, String status) {
        this.id = id;
        this.name = name;
        this.specialization = specialization;
        this.licenseNumber = licenseNumber;
        this.phone = phone;
        this.email = email;
        this.scheduleDays = scheduleDays;
        this.consultationFee = consultationFee;
        this.status = status;
    }

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public String getSpecialization() { return specialization; }
    public void setSpecialization(String specialization) { this.specialization = specialization; }
    public String getLicenseNumber() { return licenseNumber; }
    public void setLicenseNumber(String licenseNumber) { this.licenseNumber = licenseNumber; }
    public String getPhone() { return phone; }
    public void setPhone(String phone) { this.phone = phone; }
    public String getEmail() { return email; }
    public void setEmail(String email) { this.email = email; }
    public String getScheduleDays() { return scheduleDays; }
    public void setScheduleDays(String scheduleDays) { this.scheduleDays = scheduleDays; }
    public double getConsultationFee() { return consultationFee; }
    public void setConsultationFee(double consultationFee) { this.consultationFee = consultationFee; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
}
