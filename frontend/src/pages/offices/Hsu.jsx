import { useMemo, useState } from "react";

import Navbar from "../../navbar/Navbar.jsx";

import "../../styles/Login.css";
import "../../styles/hsu.css";
<<<<<<< HEAD
import { createAppointment } from "../../services/appointments.js";
import { Stethoscope, BadgeCheck } from "lucide-react";

=======

import {
  Stethoscope,
  HeartPulse,
  BadgeCheck,
} from "lucide-react";

// Available HSU services
>>>>>>> 900049fe121fb24b83c012f1c42255b705953328
const services = [
  {
    id: "freshmen",
    category: "MEDICAL SERVICES",
    title: "Medical Assessment for Freshmen",
    duration: 10,
    description: "Medical assessment for incoming freshmen students.",
    icon: <Stethoscope size={20} strokeWidth={1.8} />,
  },
  {
    id: "internship",
    category: "MEDICAL SERVICES",
    title: "Medical Assessment for Internship (COE/Practice Teaching)",
    duration: 2,
    description:
      "Medical assessment required for internship or practice teaching.",
    icon: <HeartPulse size={20} strokeWidth={1.8} />,
  },
  {
    id: "dental",
    category: "DENTAL SERVICES",
    title: "Dental Examination for Freshmen",
    duration: 5,
    description: "Dental examination for incoming freshmen students.",
    icon: <BadgeCheck size={20} strokeWidth={1.8} />,
  },
];

// Generate appointment time slots from 8:00 AM to 4:55 PM
const timeSlots = [];
for (let minutes = 8 * 60; minutes <= 16 * 60 + 55; minutes += 5) {
  const hour = Math.floor(minutes / 60);
  const minute = minutes % 60;
  const period = hour >= 12 ? "PM" : "AM";
  const displayHour = hour % 12 || 12;
  timeSlots.push(`${displayHour}:${String(minute).padStart(2, "0")} ${period}`);
}

// Format date for display
function formatDate(date) {
  return date.toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  });
}

// Get date in YYYY-MM-DD format
function getDateKey(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

// Reusable appointment calendar
function Calendar({ selectedDate, onSelectDate }) {
<<<<<<< HEAD
  const [visibleMonth, setVisibleMonth] = useState(new Date(selectedDate.getFullYear(), selectedDate.getMonth(), 1));
=======
  const [visibleMonth, setVisibleMonth] = useState(
    () =>
      new Date(
        selectedDate.getFullYear(),
        selectedDate.getMonth(),
        1
      )
  );

>>>>>>> 900049fe121fb24b83c012f1c42255b705953328
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const year = visibleMonth.getFullYear();
  const month = visibleMonth.getMonth();

  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  const days = [
    ...Array(firstDay).fill(null),
    ...Array.from({ length: daysInMonth }, (_, index) => index + 1),
  ];

  function changeMonth(amount) {
    setVisibleMonth(new Date(year, month + amount, 1));
  }

  return (
    <div className="hsu-calendar">
      <div className="hsu-calendar-header">
        <button type="button" onClick={() => changeMonth(-1)} disabled={year === today.getFullYear() && month === today.getMonth()} aria-label="Previous month">‹</button>
        <h3>{visibleMonth.toLocaleDateString("en-US", { month: "long", year: "numeric" })}</h3>
        <button type="button" onClick={() => changeMonth(1)} aria-label="Next month">›</button>
      </div>
      <div className="hsu-weekdays">
        {["S", "M", "T", "W", "T", "F", "S"].map((day, index) => <span key={`${day}-${index}`}>{day}</span>)}
      </div>
      <div className="hsu-calendar-days">
        {days.map((day, index) => {
          if (!day) return <span key={`empty-${index}`} />;
          const date = new Date(year, month, day);
          date.setHours(0, 0, 0, 0);

          const disabled = date < today;
          const selected = getDateKey(date) === getDateKey(selectedDate);
          return (
<<<<<<< HEAD
            <button key={day} type="button" disabled={disabled} className={selected ? "selected" : ""} onClick={() => onSelectDate(date)}>
=======
            <button
              key={day}
              type="button"
              disabled={disabled}
              className={selected ? "selected" : ""}
              onClick={() => onSelectDate(date)}
              aria-pressed={selected}
            >
>>>>>>> 900049fe121fb24b83c012f1c42255b705953328
              {day}
            </button>
          );
        })}
      </div>
    </div>
  );
}
export default function Hsu() {
  // Page navigation
  const [step, setStep] = useState("services");

  // Selected service
  const [selectedService, setSelectedService] = useState(null);

  // Appointment schedule
  const [selectedDate, setSelectedDate] = useState(() => {
    const date = new Date();
    date.setHours(0, 0, 0, 0);

    return date;
  });

  const [selectedTime, setSelectedTime] = useState("");

  // Student information
  const [form, setForm] = useState({
    fullName: "",
    phone: "",
    email: "",
    comments: "",
    studentNumber: "",
    lastName: "",
    firstName: "",
    course: "",
  });

<<<<<<< HEAD
=======
  // Generated ticket
  const [ticketNumber, setTicketNumber] = useState("");

>>>>>>> 900049fe121fb24b83c012f1c42255b705953328
  const selectedDateLabel = useMemo(
    () => formatDate(selectedDate),
    [selectedDate]
  );

  // Select a service and proceed to booking
  function chooseService(service) {
    setSelectedService(service);
    setSelectedTime("");
    setStep("booking");

    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  // Update student information
  function updateForm(event) {
    const { name, value } = event.target;
    setForm((previous) => ({
      ...previous,
      [name]: value,
    }));
  }

<<<<<<< HEAD
  async function confirmAppointment(event) {
=======
  // Validate appointment details and generate ticket
  function confirmAppointment(event) {
>>>>>>> 900049fe121fb24b83c012f1c42255b705953328
    event.preventDefault();

    const requiredFields = [
      form.fullName,
      form.phone,
      form.email,
      form.studentNumber,
      form.lastName,
      form.firstName,
      form.course,
    ];

    if (requiredFields.some((field) => !field.trim())) {
      alert("Please complete all required fields.");
      return;
    }

    if (!selectedTime) {
      alert("Please select an appointment time.");
      return;
    }

    try {
      const serviceTitle = selectedService.title;
      const formattedDateString = getDateKey(selectedDate);

<<<<<<< HEAD
      // Connects directly to our live, working appointments routing pipeline
      const appointment = await createAppointment({
        officeCode: "HSU",
        service: serviceTitle,
        date: formattedDateString,
        time: selectedTime,
        student: {
          name: form.fullName.trim(),
          program: form.course.trim()
        },
        feeText: "No payment required"
      });

      // Redirect securely to your ticket layout page loading the real live data parameters
      window.location.href = `/ticket?id=${encodeURIComponent(appointment.id)}&service=${encodeURIComponent(serviceTitle)}`;
    } catch (err) {
      alert("Server Write Exception: " + err.message);
    }
=======
    setTicketNumber(`HSU-${randomNumber}`);
    setStep("ticket");

    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  // Reset the form and return to service selection
  function startOver() {
    setStep("services");
    setSelectedService(null);
    setSelectedTime("");

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    setSelectedDate(today);
    setTicketNumber("");

    setForm({
      fullName: "",
      phone: "",
      email: "",
      comments: "",
      studentNumber: "",
      lastName: "",
      firstName: "",
      course: "",
    });

    window.scrollTo({ top: 0, behavior: "smooth" });
>>>>>>> 900049fe121fb24b83c012f1c42255b705953328
  }

  return (
    <div className="site-shell">
      <Navbar />

      <main className="hsu-main">
        {step !== "ticket" && (
          <header className="hsu-page-heading">
            <p className="hsu-eyebrow">RTU CAMPUS SERVICES</p>

            <h1>Health Services Unit (HSU)</h1>
<<<<<<< HEAD
            <p>Schedule your medical and dental appointments through the Health Services Unit.</p>
=======

            <p>
              Schedule your medical and dental appointments
              through the Health Services Unit.
            </p>
>>>>>>> 900049fe121fb24b83c012f1c42255b705953328
          </header>
        )}

        {/* SERVICE SELECTION STEP */}
        {step === "services" && (
          <>
            <div className="hsu-step-heading">
<<<<<<< HEAD
              <button type="button" className="hsu-back-button" onClick={() => window.history.back()}>‹</button>
=======
              <button
                type="button"
                className="hsu-back-button"
                onClick={() => window.history.back()}
              >
                ‹
              </button>

>>>>>>> 900049fe121fb24b83c012f1c42255b705953328
              <h2>Select a service</h2>
            </div>

            <section className="hsu-panel">
              <div className="hsu-panel-heading">
                <h2>Available Services</h2>
                <p>Choose the service you need to continue.</p>
              </div>

              {["MEDICAL SERVICES", "DENTAL SERVICES"].map((category) => (
                <div className="hsu-service-category" key={category}>
                  <h3>{category}</h3>

                  {services
                    .filter((service) => service.category === category)
                    .map((service) => (
<<<<<<< HEAD
                      <button type="button" className="hsu-service-option" key={service.id} onClick={() => chooseService(service)}>
                        <span className="hsu-service-icon" aria-hidden="true">
                          {service.id === "dental" ? (
                            <BadgeCheck size={20} strokeWidth={1.8} />
                          ) : (
                            <Stethoscope size={20} strokeWidth={1.8} />
                          )}
=======
                      <button
                        type="button"
                        className="hsu-service-option"
                        key={service.id}
                        onClick={() => chooseService(service)}
                      >
                        <span
                          className="hsu-service-icon"
                          aria-hidden="true"
                        >
                          {service.icon}
>>>>>>> 900049fe121fb24b83c012f1c42255b705953328
                        </span>

                        <span className="hsu-service-copy">
                          <strong>{service.title}</strong>
<<<<<<< HEAD
                          <small>{service.duration} mins · Free</small>
=======
                          <small>{service.description}</small>
>>>>>>> 900049fe121fb24b83c012f1c42255b705953328
                        </span>

                        <span className="hsu-service-arrow">›</span>
                      </button>
                    ))}
                </div>
              ))}
            </section>
          </>
        )}
<<<<<<< HEAD
         {step === "booking" && selectedService && (
          <>
            <div className="hsu-step-heading">
              <button type="button" className="hsu-back-button" onClick={() => setStep("services")}>‹</button>
              <h2>Complete your appointment</h2>
            </div>

            <form className="hsu-booking-form" onSubmit={confirmAppointment}>
              {/* STUDENT PERSONAL DATA FIELDS */}
              <section className="hsu-panel hsu-details-form">
                <div className="hsu-panel-heading">
                  <h2>1 · Your details</h2>
                  <p>Please provide your information before selecting your appointment schedule.</p>
=======

        {/* APPOINTMENT BOOKING */}
        {step === "booking" && selectedService && (
          <>
            <div className="hsu-step-heading">
              <button
                type="button"
                className="hsu-back-button"
                onClick={() => setStep("services")}
              >
                ‹
              </button>

              <h2>Complete your appointment</h2>
            </div>

            <form
              className="hsu-booking-form"
              onSubmit={confirmAppointment}
            >
              {/* STUDENT DETAILS */}
              <section className="hsu-panel hsu-details-form">
                <div className="hsu-panel-heading">
                  <h2>1 · Your details</h2>

                  <p>
                    Please provide your information before selecting
                    your appointment schedule.
                  </p>
>>>>>>> 900049fe121fb24b83c012f1c42255b705953328
                </div>

                <div className="hsu-form-grid">
                  <label className="hsu-form-field">
                    <span>Full Name *</span>
<<<<<<< HEAD
                    <input name="fullName" value={form.fullName} onChange={updateForm} placeholder="Enter your full name" required />
=======

                    <input
                      name="fullName"
                      value={form.fullName}
                      onChange={updateForm}
                      placeholder="Enter your full name"
                      required
                    />
>>>>>>> 900049fe121fb24b83c012f1c42255b705953328
                  </label>

                  <label className="hsu-form-field">
                    <span>Phone *</span>

                    <div className="hsu-phone-input">
                      <span>+63</span>
<<<<<<< HEAD
                      <input name="phone" value={form.phone} onChange={updateForm} placeholder="9XX XXX XXXX" inputMode="tel" required />
=======

                      <input
                        name="phone"
                        value={form.phone}
                        onChange={updateForm}
                        placeholder="9XX XXX XXXX"
                        inputMode="tel"
                        required
                      />
>>>>>>> 900049fe121fb24b83c012f1c42255b705953328
                    </div>
                  </label>

                  <label className="hsu-form-field">
                    <span>Email *</span>
<<<<<<< HEAD
                    <input name="email" type="email" value={form.email} onChange={updateForm} placeholder="yourname@rtu.edu.ph" required />
=======

                    <input
                      name="email"
                      type="email"
                      value={form.email}
                      onChange={updateForm}
                      placeholder="yourname@rtu.edu.ph"
                      required
                    />
>>>>>>> 900049fe121fb24b83c012f1c42255b705953328
                  </label>

                  <label className="hsu-form-field">
                    <span>Student Number *</span>
<<<<<<< HEAD
                    <input name="studentNumber" value={form.studentNumber} onChange={updateForm} placeholder="Enter your student number" required />
=======

                    <input
                      name="studentNumber"
                      value={form.studentNumber}
                      onChange={updateForm}
                      placeholder="Enter your student number"
                      required
                    />
>>>>>>> 900049fe121fb24b83c012f1c42255b705953328
                  </label>

                  <label className="hsu-form-field">
                    <span>Last Name *</span>
<<<<<<< HEAD
                    <input name="lastName" value={form.lastName} onChange={updateForm} placeholder="Enter your last name" required />
=======

                    <input
                      name="lastName"
                      value={form.lastName}
                      onChange={updateForm}
                      placeholder="Enter your last name"
                      required
                    />
>>>>>>> 900049fe121fb24b83c012f1c42255b705953328
                  </label>

                  <label className="hsu-form-field">
                    <span>First Name *</span>
<<<<<<< HEAD
                    <input name="firstName" value={form.firstName} onChange={updateForm} placeholder="Enter your first name" required />
=======

                    <input
                      name="firstName"
                      value={form.firstName}
                      onChange={updateForm}
                      placeholder="Enter your first name"
                      required
                    />
>>>>>>> 900049fe121fb24b83c012f1c42255b705953328
                  </label>

                  <label className="hsu-form-field">
                    <span>Course / Major *</span>
<<<<<<< HEAD
                    <input name="course" value={form.course} onChange={updateForm} placeholder="e.g. BSIT" required />
=======

                    <input
                      name="course"
                      value={form.course}
                      onChange={updateForm}
                      placeholder="e.g. BSIT"
                      required
                    />
>>>>>>> 900049fe121fb24b83c012f1c42255b705953328
                  </label>

                  <label className="hsu-form-field hsu-comments-field">
                    <span>Comments</span>
<<<<<<< HEAD
                    <textarea name="comments" value={form.comments} onChange={updateForm} rows="3" placeholder="Add any additional information (optional)" />
=======

                    <textarea
                      name="comments"
                      value={form.comments}
                      onChange={updateForm}
                      rows="3"
                      placeholder="Add any additional information (optional)"
                    />
>>>>>>> 900049fe121fb24b83c012f1c42255b705953328
                  </label>
                </div>

                <div className="hsu-policy-box">
                  <h3>Booking policy</h3>
<<<<<<< HEAD
                  <p>Please avoid double booking. Submitting multiple or repeated bookings may be considered a violation of the appointment policy.</p>
                  <h3>Cancellation policy</h3>
                  <p>You can cancel or reschedule your appointment before the appointment time.</p>
                  <h3>Additional information</h3>
                  <p>When booking with the Health Services Unit, you may receive appointment-specific communications and reminders.</p>
                </div>
              </section>

              {/* TIMELINE SCHEDULING CALENDAR SELECTION LAYER */}
              <section className="hsu-panel hsu-schedule-panel">
                <div className="hsu-panel-heading">
                  <h2>2 · Pick a date and time</h2>
                  <p>{selectedService.title} · {selectedService.duration} mins · Free</p>
                  <p>Select an available appointment date and time.</p>
=======

                  <p>
                    Please avoid double booking. Submitting multiple
                    or repeated bookings may be considered a violation
                    of the appointment policy.
                  </p>

                  <h3>Cancellation policy</h3>

                  <p>
                    You can cancel or reschedule your appointment
                    before the appointment time.
                  </p>

                  <h3>Additional information</h3>

                  <p>
                    When booking with the Health Services Unit,
                    you may receive appointment-specific
                    communications and reminders.
                  </p>
                </div>
              </section>

              {/* APPOINTMENT SCHEDULE */}
              <section className="hsu-panel hsu-schedule-panel">
                <div className="hsu-panel-heading">
                  <h2>2 · Pick a date and time</h2>

                  <p>
                    {selectedService.title} · {selectedService.duration} mins · Free
                  </p>

                  <p>
                    Select an available appointment date and time.
                  </p>
>>>>>>> 900049fe121fb24b83c012f1c42255b705953328
                </div>

                <div className="hsu-schedule-content">
                  <div className="hsu-calendar-column">
<<<<<<< HEAD
                    <Calendar selectedDate={selectedDate} onSelectDate={(date) => { setSelectedDate(date); setSelectedTime(""); }} />
=======
                    <Calendar
                      selectedDate={selectedDate}
                      onSelectDate={(date) => {
                        setSelectedDate(date);
                        setSelectedTime("");
                      }}
                    />
>>>>>>> 900049fe121fb24b83c012f1c42255b705953328
                  </div>

                  <div className="hsu-time-column">
                    <h3>{selectedDateLabel}</h3>
                    <div className="hsu-time-grid">
                      {timeSlots
                        .filter((time) => selectedService.duration !== 10 || (time !== "4:50 PM" && time !== "4:55 PM"))
                        .map((time) => (
                          <button key={time} type="button" className={selectedTime === time ? "selected" : ""} onClick={() => setSelectedTime(time)}>
                            {time}
                          </button>
                        ))}
                    </div>
                    {!selectedTime && <p className="hsu-selection-hint">Please select an appointment time.</p>}
                  </div>
                </div>
              </section>

              {/* SUBMIT APPOINTMENT */}
              <div className="hsu-booking-submit">
                <button type="submit" className="hsu-primary-button">Generate Ticket</button>
              </div>
            </form>
          </>
        )}
<<<<<<< HEAD
=======

        {/* GENERATED TICKET */}
        {step === "ticket" && selectedService && (
          <section className="hsu-ticket-page">
            <h1>Your ticket</h1>

            <div className="hsu-ticket-card">
              <p className="hsu-ticket-label">Control number</p>

              <h2>{ticketNumber}</h2>

              <div className="hsu-ticket-details">
                <p>
                  <strong>HEALTH SERVICES UNIT</strong>
                </p>

                <p>{selectedService.title}</p>
                <p>{form.fullName}</p>
                <p>{form.studentNumber}</p>

                <p>
                  {selectedDateLabel} · {selectedTime}
                </p>
              </div>

              <div className="hsu-ticket-note">
                Appointment fee: <strong>FREE</strong>
              </div>

              <p className="hsu-ticket-format">
                Please keep a copy of your appointment ticket.
              </p>

              <div className="hsu-ticket-actions">
                <button
                  type="button"
                  className="hsu-primary-button"
                  onClick={() => window.print()}
                >
                  Save / Print Ticket
                </button>

                <button
                  type="button"
                  className="hsu-secondary-button"
                  onClick={startOver}
                >
                  Back to HSU
                </button>
              </div>
            </div>
          </section>
        )}
>>>>>>> 900049fe121fb24b83c012f1c42255b705953328
      </main>
    </div>
  );
}
