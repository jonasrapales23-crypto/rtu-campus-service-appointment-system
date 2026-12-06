import { useMemo, useState, useEffect } from "react";
import Navbar from "../../navbar/Navbar.jsx";
import { createAppointment } from "../../services/appointments.js";
import "../../styles/Login.css";
import "../../styles/hsu.css";
import { Stethoscope, HeartPulse, BadgeCheck } from "lucide-react";

const services = [
  { id: "freshmen", category: "MEDICAL SERVICES", title: "Medical Assessment for Freshmen", duration: 10, description: "Medical assessment for incoming freshmen students.", icon: <Stethoscope size={20} strokeWidth={1.8} /> },
  { id: "internship", category: "MEDICAL SERVICES", title: "Medical Assessment for Internship (COE/Practice Teaching)", duration: 2, description: "Medical assessment required for internship or practice teaching.", icon: <HeartPulse size={20} strokeWidth={1.8} /> },
  { id: "dental", category: "DENTAL SERVICES", title: "Dental Examination for Freshmen", duration: 5, description: "Dental examination for incoming freshmen students.", icon: <BadgeCheck size={20} strokeWidth={1.8} /> }
];

function formatDate(date) {
  return date.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric" });
}

function getDateKey(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function Calendar({ selectedDate, onSelectDate }) {
  const [visibleMonth, setVisibleMonth] = useState(new Date(selectedDate.getFullYear(), selectedDate.getMonth(), 1));
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const year = visibleMonth.getFullYear(); const month = visibleMonth.getMonth();
  const firstDay = new Date(year, month, 1).getDay(); const daysInMonth = new Date(year, month + 1, 0).getDate();
  const days = [...Array(firstDay).fill(null), ...Array.from({ length: daysInMonth }, (_, i) => i + 1)];

  return (
    <div className="hsu-calendar">
      <div className="hsu-calendar-header">
        <button type="button" onClick={() => setVisibleMonth(new Date(year, month - 1, 1))} disabled={year === today.getFullYear() && month === today.getMonth()}>‹</button>
        <h3>{visibleMonth.toLocaleDateString("en-US", { month: "long", year: "numeric" })}</h3>
        <button type="button" onClick={() => setVisibleMonth(new Date(year, month + 1, 1))}>›</button>
      </div>
      <div className="hsu-weekdays">
        {["S", "M", "T", "W", "T", "F", "S"].map((day, i) => <span key={`weekday-${day}-${i}`}>{day}</span>)}
      </div>
           <div className="hsu-calendar-days">
        {days.map((day, index) => {
          if (day === null) return <span key={`hsu-empty-cell-${index}`} />;
          const date = new Date(year, month, day); 
          date.setHours(0, 0, 0, 0);
          
          const isWeekend = date.getDay() === 0 || date.getDay() === 6;
          const disabled = date < today || isWeekend;
          
          return (
            <button key={`hsu-active-day-${day}`} type="button" disabled={disabled} className={getDateKey(date) === getDateKey(selectedDate) ? "selected" : ""} onClick={() => onSelectDate(date)}>
              {day}
            </button>
          );
        })}
      </div>

    </div>
  );
}

function PickupTimeGrid({ selectedDate, selectedTime, onSelectTime, appointmentsRows, timeSlots }) {
  const selectedDateKey = getDateKey(selectedDate);
  return (
    <div className="hsu-time-column">
      <h3>{formatDate(selectedDate)}</h3>
      <div className="hsu-time-grid" style={{ display: "grid", gridTemplateColumns: "repeat(2, 1fr)", gap: "8px", maxHeight: "300px", overflowY: "auto" }}>
                {timeSlots.map((slot) => {
          const lbl = slot.time;
          const booked = appointmentsRows ? appointmentsRows.filter(r => {
            const cleanRowDate = String(r.date || r.appointment_date || "").split("T")[0].trim();
            if (cleanRowDate !== selectedDateKey) return false;
            if (["Cancelled", "cancelled"].includes(r.status)) return false;

            const getMinutes = (tStr) => {
              const clean = String(tStr || "").trim().toUpperCase();
              const match = clean.match(/^(\d{1,2}):(\d{2})(?::\d{2})?\s*(AM|PM)?$/);
              if (!match) return 0;
              let h = parseInt(match[1]);
              const m = parseInt(match[2]);
              const ampm = match[3];
              if (ampm === "PM" && h < 12) h += 12;
              if (!ampm && h === 4) h = 16; 
              return h * 60 + m;
            };

            return getMinutes(r.time || r.time_slot) === getMinutes(lbl);
          }).length : 0;

          const remaining = Math.max(0, slot.capacity - booked); const closed = slot.closed === 1 || slot.closed === true; const full = remaining === 0 || closed;

          return (
            <button key={`time-slot-${lbl}`} type="button" disabled={full} className={`${selectedTime === lbl ? "selected" : ""} ${full ? "slot-full-disabled" : ""}`} onClick={() => onSelectTime(lbl)} style={full ? { opacity: 0.5, backgroundColor: "#f3f4f6", cursor: "not-allowed" } : {}}>
              {lbl} {closed ? <span> · Closed</span> : full ? <span style={{ color: "#dc2626", fontWeight: "700" }}> · Full</span> : <span style={{ color: "#059669" }}> · {remaining} slots</span>}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export default function Hsu() {
  const [step, setStep] = useState("services"); 
  const [selectedService, setSelectedService] = useState(null);
  const [selectedDate, setSelectedDate] = useState(() => {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  while (d.getDay() === 0 || d.getDay() === 6) d.setDate(d.getDate() + 1);
  return d;
});
  const [selectedTime, setSelectedTime] = useState(""); 
  const [appointmentsRows, setAppointmentsRows] = useState([]); 
  const [timeSlots, setTimeSlots] = useState([]);
  const [form, setForm] = useState({ phone: "", email: "", comments: "", lastName: "", firstName: "", course: "" });
  const selectedDateLabel = useMemo(() => formatDate(selectedDate), [selectedDate]);

   useEffect(() => {
    fetch(`${import.meta.env.VITE_API_URL || "http://localhost:5000"}/api/admin/appointments/HSU")
      .then(res => res.json())
      .then(data => { if (Array.isArray(data)) setAppointmentsRows(data); })
      .catch(err => console.error("Dynamic clinic slot tracker failure:", err));
      
    fetch(`${import.meta.env.VITE_API_URL || "http://localhost:5000"}/api/slots/HSU")
      .then(res => res.json())
      .then(data => { if (Array.isArray(data)) setTimeSlots(data); })
      .catch(err => console.error("Database slots load failure:", err));
  }, [selectedDate]);

  function chooseService(s) { 
    setSelectedService(s); 
    setSelectedTime(""); 
    setStep("booking"); 
    window.scrollTo({ top: 0, behavior: "smooth" }); 
  }
  
  function updateForm(e) { 
    setForm(prev => ({ ...prev, [e.target.name]: e.target.value })); 
  }

    async function confirmAppointment(e) {
    e.preventDefault(); 
    const activeNo = localStorage.getItem("studentNumber") || ""; 
    const activeName = localStorage.getItem("profileName") || "";
    if (!activeNo || !activeName) { alert("Please log in fresh."); return; }
    if (!selectedTime) { alert("Please select a time slot."); return; }
    
    try {
      const countRes = await fetch(`http://localhost:5000/api/appointments/count?officeCode=HSU&date=${getDateKey(selectedDate)}&time=${encodeURIComponent(selectedTime)}`);
      const countData = await countRes.json();
      
      const currentSlotConfig = timeSlots.find(s => String(s.time).toLowerCase().trim() === String(selectedTime).toLowerCase().trim());
      const maxCapacityAllowed = currentSlotConfig ? currentSlotConfig.capacity : 12;

      if (countData.count >= maxCapacityAllowed) {
        alert("This specific time slot has reached full capacity. Please select an alternative appointment schedule.");
        return;
      }

      const app = await createAppointment({
        officeCode: "HSU", service: selectedService.title, date: getDateKey(selectedDate), time: selectedTime,
        studentNumber: activeNo, profileName: activeName, student: { name: activeName, program: activeNo }, feeText: "No payment required"
      });
      window.location.href = `/ticket?id=${encodeURIComponent(app.id)}&service=${encodeURIComponent(selectedService.title)}&price=0.00`;
    } catch (err) { alert(err.message); }
  }


  return (
    <div className="site-shell">
      <Navbar />

      <main className="hsu-main">
        <header className="hsu-page-heading">
          <p className="hsu-eyebrow">RTU CAMPUS SERVICES</p>
          <h1>Health Services Unit (HSU)</h1>
          <p>Schedule your medical and dental appointments through the Health Services Unit.</p>
        </header>

        {step === "services" && (
          <>
            <div className="hsu-step-heading">
              <button type="button" className="hsu-back-button" onClick={() => window.history.back()}>‹</button>
              <h2>Select a service</h2>
            </div>

            <section className="hsu-panel">
              <div className="hsu-panel-heading">
                <h2>Available Services</h2>
                <p>Choose the service you need to continue.</p>
              </div>

              {["MEDICAL SERVICES", "DENTAL SERVICES"].map((categoryName) => (
                <div className="hsu-service-category" key={categoryName}>
                  <h3>{categoryName}</h3>
                  {services
                    .filter((service) => service.category === categoryName)
                    .map((service) => (
                      <button type="button" className="hsu-service-option" key={service.id} onClick={() => chooseService(service)}>
                        <span className="hsu-service-icon" aria-hidden="true">{service.icon}</span>
                        <span className="hsu-service-copy">
                          <strong>{service.title}</strong>
                          <small>{service.description}</small>
                        </span>
                        <span className="hsu-service-arrow">›</span>
                      </button>
                    ))}
                </div>
              ))}
            </section>
          </>
        )}

        {step === "booking" && selectedService && (
          <>
            <div className="hsu-step-heading">
              <button type="button" className="hsu-back-button" onClick={() => setStep("services")}>‹</button>
              <h2>Complete your appointment</h2>
            </div>

            <form className="hsu-booking-form" onSubmit={confirmAppointment}>
              <section className="hsu-panel hsu-details-form">
                <div className="hsu-panel-heading">
                  <h2>1 · Your details</h2>
                  <p>Please provide your information before selecting your appointment schedule.</p>
                </div>

                <div className="hsu-form-grid">
                  <label className="hsu-form-field">
                    <span>First Name *</span>
                    <input name="firstName" value={form.firstName} onChange={updateForm} placeholder="Enter your first name" required />
                  </label>
                  <label className="hsu-form-field">
                    <span>Last Name *</span>
                    <input name="lastName" value={form.lastName} onChange={updateForm} placeholder="Enter your last name" required />
                  </label>
                  <label className="hsu-form-field">
                    <span>Phone *</span>
                    <div className="hsu-phone-input"><span>+63</span><input name="phone" value={form.phone} onChange={updateForm} placeholder="9XX XXX XXXX" inputMode="tel" required /></div>
                  </label>
                  <label className="hsu-form-field">
                    <span>Email *</span>
                    <input name="email" type="email" value={form.email} onChange={updateForm} placeholder="yourname@rtu.edu.ph" required />
                  </label>
                  <label className="hsu-form-field">
                    <span>Course / Major *</span>
                    <input name="course" value={form.course} onChange={updateForm} placeholder="e.g. BSIT" required />
                  </label>
                  <label className="hsu-form-field hsu-comments-field">
                    <span>Comments</span>
                    <textarea name="comments" value={form.comments} onChange={updateForm} rows="3" placeholder="Add any additional information (optional)" />
                  </label>
                </div>

                <div className="hsu-policy-box">
                  <h3>Booking policy</h3>
                  <p>Please avoid double booking. Submitting multiple or repeated bookings may be considered a violation of the appointment policy.</p>
                  <h3>Cancellation policy</h3>
                  <p>You can cancel or reschedule your appointment before the appointment time.</p>
                </div>
              </section>

              <section className="hsu-panel hsu-schedule-panel">
                <div className="hsu-panel-heading">
                  <h2>2 · Pick a date and time</h2>
                  <p>{selectedService.title} · Free</p>
                  <p>Select an available appointment date and time.</p>
                </div>

                <div className="hsu-schedule-content">
                  <div className="hsu-calendar-column">
                    <Calendar selectedDate={selectedDate} onSelectDate={(date) => { setSelectedDate(date); setSelectedTime(""); }} />
                  </div>
                  
                  <PickupTimeGrid
                    selectedDate={selectedDate}
                    selectedTime={selectedTime}
                    onSelectTime={setSelectedTime}
                    appointmentsRows={appointmentsRows}
                    timeSlots={timeSlots}
                  />
                </div>
              </section>

              <div className="hsu-booking-submit"><button type="submit" className="hsu-primary-button">Generate Ticket</button></div>
            </form>
          </>
        )}
      </main>
    </div>
  );
}
