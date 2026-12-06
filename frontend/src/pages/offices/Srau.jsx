import { useState, useEffect, useMemo } from "react";
import Navbar from "../../navbar/Navbar.jsx";
import { createAppointment } from "../../services/appointments.js";
import "../../styles/Login.css";
import "../../styles/hsu.css";
import "../../styles/Srau.css";
import { FileText, Award, Stamp, ScrollText } from "lucide-react";

const servicesList = [
  { id: "tor", title: "Transcript of Records", description: "Request an official copy of your academic records." },
  { id: "certificates", title: "Certificates", description: "Request school-related certificates." },
  { id: "ctc", title: "CTC / Authentication", description: "Request certified true copies or authentication." },
  { id: "diploma", title: "Diploma", description: "Request a copy or replacement of your diploma." },
];

function addWorkingDays(date, count) {
  const result = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  let added = 0;
  while (added < count) {
    result.setDate(result.getDate() + 1);
    if (result.getDay() !== 0 && result.getDay() !== 6) {
      added++;
    }
  }
  return result;
}

function formatDate(date) {
  return date.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric" });
}

function getDateKey(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function UploadBox({ title, note, file, onChange }) {
  return (
    <label className="srau-upload-box">
      <span className="srau-upload-symbol" aria-hidden="true">↑</span>
      <strong>{title}</strong>
      {file ? <span className="upload-file-name">{file.name}</span> : <span className="upload-note">{note}</span>}
      <input type="file" accept=".pdf,.jpg,.jpeg,.png" onChange={onChange} />
      <span className="upload-action">{file ? "Change file" : "Choose file"}</span>
    </label>
  );
}
function Calendar({ selectedDate, onSelectDate, earliestPickup }) {
  const [visibleMonth, setVisibleMonth] = useState(() => new Date(earliestPickup.getFullYear(), earliestPickup.getMonth(), 1));
  const year = visibleMonth.getFullYear(); 
  const month = visibleMonth.getMonth();
  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const days = [...Array(firstDay).fill(null), ...Array.from({ length: daysInMonth }, (_, index) => index + 1)];
  const minimumMonth = new Date(earliestPickup.getFullYear(), earliestPickup.getMonth(), 1);

  return (
    <div className="hsu-calendar">
      <div className="hsu-calendar-header">
        <button type="button" onClick={() => setVisibleMonth(new Date(year, month - 1, 1))} disabled={visibleMonth.getTime() <= minimumMonth.getTime()}>‹</button>
        <h3>{visibleMonth.toLocaleDateString("en-US", { month: "long", year: "numeric" })}</h3>
        <button type="button" onClick={() => setVisibleMonth(new Date(year, month + 1, 1))}>›</button>
      </div>
      <div className="hsu-weekdays">
        {["S", "M", "T", "W", "T", "F", "S"].map((day, index) => <span key={`srau-wd-${day}-${index}`}>{day}</span>)}
      </div>
      <div className="hsu-calendar-days">
        {days.map((day, index) => {
          if (!day) return <span key={`srau-empty-day-${index}`} />;
          const date = new Date(year, month, day); date.setHours(0, 0, 0, 0);
          const disabled = date < earliestPickup || date.getDay() === 0 || date.getDay() === 6;
          return (
            <button key={`srau-active-day-${day}`} type="button" disabled={disabled} className={getDateKey(date) === getDateKey(selectedDate) ? "selected" : ""} onClick={() => onSelectDate(date)}>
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
            <button key={`srau-slot-${lbl}`} type="button" disabled={full} className={`${selectedTime === lbl ? "selected" : ""} ${full ? "slot-full-disabled" : ""}`} onClick={() => onSelectTime(lbl)} style={full ? { opacity: 0.5, backgroundColor: "#f3f4f6", cursor: "not-allowed" } : {}}>
              {lbl} {closed ? <span> · Closed</span> : full ? <span style={{ color: "#dc2626", fontWeight: "700" }}> · Full</span> : <span style={{ color: "#059669" }}> · {remaining} slots</span>}
            </button>
          );
        })}
      </div>
    </div>
  );
}
export default function Srau() {
  const [step, setStep] = useState("services");
  const [service, setService] = useState(servicesList[0]);
  const [torLevel, setTorLevel] = useState("Undergraduate");
  const [liveTorLevels, setLiveTorLevels] = useState([]);
  const [allBaseServices, setAllBaseServices] = useState([]);
  const [stampFee, setStampFee] = useState(30.00);

  const [validId, setValidId] = useState(null);
  const [requiredDocument, setRequiredDocument] = useState(null);
  const [claimant, setClaimant] = useState("");
  const [authorizationLetter, setAuthorizationLetter] = useState(null);
  const [receiverId, setReceiverId] = useState(null);
  const [receiverName, setReceiverName] = useState("");

  const [appointmentsRows, setAppointmentsRows] = useState([]);
  const [timeSlots, setTimeSlots] = useState([]);
  const [message, setMessage] = useState("");

  const today = useMemo(() => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; }, []);
  const earliestPickup = useMemo(() => addWorkingDays(today, 5), [today]);
  const [selectedDate, setSelectedDate] = useState(() => addWorkingDays(new Date(), 5));
  const [selectedTime, setSelectedTime] = useState("");

  useEffect(() => {
    fetch(`${import.meta.env.VITE_API_URL || "http://localhost:5000"}/api/admin/services/4/sub-services")
      .then((res) => res.json())
      .then((data) => {
        if (Array.isArray(data)) {
          const activeRows = data.filter((item) => item.available === 1 || item.available === true);
          setLiveTorLevels(activeRows);
          if (activeRows.length > 0) {
            setTorLevel(activeRows[0].name);
          }
        }
      })
      .catch((err) => console.error("Database SRAU sub-services load error:", err));

    fetch(`${import.meta.env.VITE_API_URL || "http://localhost:5000"}/api/admin/services/SRAU")
      .then((res) => res.json())
      .then((data) => {
        if (Array.isArray(data)) {
          setAllBaseServices(data);
          const torParentRow = data.find(s => s.id === 4 || String(s.service_name).toLowerCase().includes("transcript"));
          if (torParentRow) {
            const rawStamp = parseFloat(torParentRow.fee_text || torParentRow.fee);
            if (!isNaN(rawStamp)) setStampFee(rawStamp);
          }
        }
      })
      .catch((err) => console.error("Database master SRAU service lookup error:", err));
  }, []);

  useEffect(() => {
    fetch(`${import.meta.env.VITE_API_URL || "http://localhost:5000"}/api/admin/appointments/SRAU")
      .then((res) => res.json())
      .then((data) => { if (Array.isArray(data)) setAppointmentsRows(data); })
      .catch((err) => console.error("Dynamic student slot tracker error:", err));
  }, [selectedDate]);

  useEffect(() => {
    fetch(`${import.meta.env.VITE_API_URL || "http://localhost:5000"}/api/slots/SRAU")
      .then((res) => res.json())
      .then((data) => { if (Array.isArray(data)) setTimeSlots(data); })
      .catch((err) => console.error("Database slots load crash:", err));
  }, []);

  const calculatedFee = useMemo(() => {
    if (service.id === "tor") {
      const match = liveTorLevels.find(l => String(l.name).trim() === String(torLevel).trim());
      const documentBasePrice = match ? parseFloat(match.fee) : 150.00;
      return documentBasePrice + stampFee;
    } else {
      const matchedRow = allBaseServices.find(s => String(s.service_name).toLowerCase().trim() === String(service.title).toLowerCase().trim());
      return matchedRow ? parseFloat(matchedRow.fee_text || matchedRow.fee) : 150.00;
    }
  }, [service, torLevel, liveTorLevels, allBaseServices, stampFee]);
  function chooseService(item) {
    setService(item);
    setStep("booking");
    setMessage("");
    setSelectedTime("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setMessage("");

    const activeStudentNumber = localStorage.getItem("studentNumber") || "";
    const activeProfileName = localStorage.getItem("profileName") || "";

    if (!activeStudentNumber || !activeProfileName) {
      setMessage("Authentication session missing. Please log in fresh.");
      return;
    }

    if (!validId || !requiredDocument) {
      setMessage("Please upload your valid ID and required document.");
      return;
    }

    if (!claimant) {
      setMessage("Please select who will claim the document.");
      return;
    }

    if (claimant === "someone-else") {
      if (!authorizationLetter || !receiverId || !receiverName.trim()) {
        setMessage("Please complete the receiver details and upload the authorization letter and receiver's ID.");
        return;
      }
    }

    if (!selectedDate || !selectedTime) {
      setMessage("Please select a pickup date and time.");
      return;
    }

    try {
      setMessage("Verifying office slot capacity...");
      const formattedDateString = getDateKey(selectedDate);
      
      const countRes = await fetch(`http://localhost:5000/api/appointments/count?officeCode=SRAU&date=${formattedDateString}&time=${encodeURIComponent(selectedTime)}`);
      const countData = await countRes.json();
      
      const currentSlotConfig = timeSlots.find(s => String(s.time).toLowerCase().trim() === String(selectedTime).toLowerCase().trim());
      const maxCapacityAllowed = currentSlotConfig ? currentSlotConfig.capacity : 12;

      if (countData.count >= maxCapacityAllowed) {
        setMessage("This specific time slot has reached full capacity. Please select an alternative pickup schedule.");
        return;
      }

      setMessage("Connecting to backend database...");
      const absoluteTotalPriceText = String(calculatedFee.toFixed(2));
      const targetServiceText = service.id === "tor" ? `Transcript of Records (${torLevel})` : service.title;

      const appointment = await createAppointment({
        officeCode: "SRAU",
        service: targetServiceText,
        date: formattedDateString,
        time: selectedTime,
        receiverName: claimant === "someone-else" ? receiverName.trim() : "",
        studentNumber: activeStudentNumber,
        profileName: activeProfileName,
        student: { name: activeProfileName, program: activeStudentNumber },
        feeText: absoluteTotalPriceText
      });

      window.location.href = `/ticket?id=${encodeURIComponent(appointment.id)}&service=${encodeURIComponent(targetServiceText)}&price=${encodeURIComponent(absoluteTotalPriceText)}`;
    } catch (err) {
      setMessage("Database Connection Error: " + err.message);
    }
  }

  function startOver() {
    setStep("services");
    setService(servicesList[0]);
    setTorLevel("Undergraduate");
    setValidId(null);
    setRequiredDocument(null);
    setClaimant("");
    setAuthorizationLetter(null);
    setReceiverId(null);
    setReceiverName("");
    setSelectedDate(earliestPickup);
    setSelectedTime("");
    setMessage("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  return (
    <div className="site-shell">
      <Navbar />

      <main className="hsu-main srau-main">
        <header className="hsu-page-heading">
          <p className="hsu-eyebrow">RTU CAMPUS SERVICES</p>
          <h1>University Registrar's Office (SRAU)</h1>
          <p>Request your academic documents and schedule your pickup through the University Registrar's Office.</p>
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
                <p>Choose the document or service you need to proceed with your transaction configuration parameters.</p>
              </div>

              <div className="srau-service-list">
                {servicesList.map((item) => (
                  <button type="button" className="hsu-service-option" key={item.id} onClick={() => chooseService(item)}>
                    <span className="hsu-service-icon srau-service-icon" aria-hidden="true">
                      {item.id === "tor" ? <FileText size={20} strokeWidth={1.8} /> : 
                       item.id === "certificates" ? <Award size={20} strokeWidth={1.8} /> : 
                       item.id === "ctc" ? <Stamp size={20} strokeWidth={1.8} /> : 
                       <ScrollText size={20} strokeWidth={1.8} />}
                    </span>
                    <span className="hsu-service-copy">
                      <strong>{item.title}</strong>
                      <small>{item.description}</small>
                    </span>
                    <span className="hsu-service-arrow">›</span>
                  </button>
                ))}
              </div>
            </section>
          </>
        )}
        {step === "booking" && (
          <>
            <div className="hsu-step-heading">
              <button type="button" className="hsu-back-button" onClick={() => setStep("services")}>‹</button>
              <h2>Complete your document request</h2>
            </div>

            <form className="hsu-booking-form" onSubmit={handleSubmit}>
              <section className="hsu-panel">
                <div className="hsu-panel-heading">
                  <h2>1 · Selected service</h2>
                  <p>{service.title}</p>
                </div>

                {service.id === "tor" && (
                  <label className="hsu-form-field">
                    <span>Academic Program Track *</span>
                    <select
                      className="srau-level-select"
                      value={torLevel}
                      onChange={(event) => setTorLevel(event.target.value)}
                    >
                      {liveTorLevels.length > 0 ? (
                        liveTorLevels.map((lvl) => (
                          <option key={lvl.id} value={lvl.name}>{lvl.name}</option>
                        ))
                      ) : (
                        <>
                          <option value="Undergraduate">Undergraduate</option>
                          <option value="Graduate (Master's)">Graduate (Master's)</option>
                          <option value="Doctoral (PhD)">Doctoral (PhD)</option>
                        </>
                      )}
                    </select>
                  </label>
                )}

                <div className="srau-fee-note">
                  <strong>Fee Configured:</strong>{" "}
                  {service.id === "tor" ? (
                    (() => {
                      const match = liveTorLevels.find(l => String(l.name).trim() === String(torLevel).trim());
                      const docBase = match ? parseFloat(match.fee) : 150.00;
                      return `₱${docBase.toFixed(2)} (Document Fee) + ₱${stampFee.toFixed(2)} (Stamp) = ₱${calculatedFee.toFixed(2)}`;
                    })()
                  ) : (
                    `₱${calculatedFee.toFixed(2)}`
                  )}
                  {" · "}
                  <strong>Processing Matrix:</strong> 5 working days
                </div>
              </section>

              <section className="hsu-panel">
                <div className="hsu-panel-heading">
                  <h2>2 · Upload requirements</h2>
                  <p>Upload clear copies of the required documents. Accepted formats: PDF, JPG, JPEG, and PNG.</p>
                </div>

                <div className="srau-upload-grid">
                  <UploadBox title="Valid ID *" note="Upload a copy of your valid ID" file={validId} onChange={(e) => setValidId(e.target.files?.[0] || null)} />
                  <UploadBox title="Required document *" note="Upload the document required by the office" file={requiredDocument} onChange={(e) => setRequiredDocument(e.target.files?.[0] || null)} />
                </div>
              </section>

              <section className="hsu-panel">
                <div className="hsu-panel-heading">
                  <h2>3 · Who will claim the document?</h2>
                  <p>Select who will personally pick up the requested document.</p>
                </div>

                <label className="hsu-form-field">
                  <span>Claimant *</span>
                  <select className="srau-level-select" value={claimant} onChange={(e) => setClaimant(e.target.value)} required>
                    <option value="">Select who will claim the document</option>
                    <option value="me">I will claim it myself</option>
                    <option value="someone-else">Someone else will claim it</option>
                  </select>
                </label>

                {claimant === "someone-else" && (
                  <div className="srau-claimant-extra">
                    <div className="srau-upload-grid">
                      <UploadBox title="Authorization letter *" note="Upload the signed authorization letter" file={authorizationLetter} onChange={(e) => setAuthorizationLetter(e.target.files?.[0] || null)} />
                      <UploadBox title="Receiver's valid ID *" note="Upload the receiver's valid ID" file={receiverId} onChange={(e) => setReceiverId(e.target.files?.[0] || null)} />
                    </div>

                    <label className="hsu-form-field">
                      <span>Full name of the receiver *</span>
                      <input type="text" value={receiverName} onChange={(e) => setReceiverName(e.target.value)} placeholder="Enter receiver's full name" required />
                    </label>
                  </div>
                )}
              </section>

              <section className="hsu-panel hsu-schedule-panel">
                <div className="hsu-panel-heading">
                  <h2>4 · Pick a pickup date and time</h2>
                  <p>{service.title} · ₱{calculatedFee.toFixed(2)}</p>
                  <p>Earliest pickup: {formatDate(earliestPickup)}. Your document needs five working days of processing.</p>
                </div>

                <div className="hsu-booking-form-schedule">
                  <div>
                    <Calendar selectedDate={selectedDate} earliestPickup={earliestPickup} onSelectDate={(date) => setSelectedDate(date)} />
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

              {message && <p className="srau-message" role="alert">{message}</p>}

              <div className="hsu-booking-submit">
                <button type="submit" className="hsu-primary-button">Generate Ticket</button>
              </div>
            </form>
          </>
        )}
      </main>
    </div>
  );
}
