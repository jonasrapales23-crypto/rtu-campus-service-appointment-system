import { useEffect, useMemo, useState } from "react";
import { createAppointment, fetchAdminAppointments, updateAdminStatus } from "../../services/appointments.js";
import Navbar from "../../navbar/Navbar.jsx";
import CalendarSlotManagement from "../CalendarSlotManagement/CalendarSlotManagement.jsx";
import VerifyAtCounterModal from "../components/VerifyAtCounterModal.jsx";
import "../MisuAdmin/MisuAdmin.css";
import useDailySlots from "../CalendarSlotManagement/useDailySlots.js";
import "./HsuAdmin.css";

const seedServices = [
  { name: "Medical Assessment (Freshmen)", available: true, eligibility: "Freshmen" },
  { name: "Medical Assessment (Internship)", available: true, eligibility: "Internship students" },
  { name: "Dental Examination (Freshmen)", available: true, eligibility: "Freshmen" },
  { name: "Medical Consultation", available: true, eligibility: "As set by HSU" },
  { name: "Dental Consultation", available: true, eligibility: "As set by HSU" }
];

const navSections = ["Dashboard", "Appointments", "Slots", "Services", "Reports"];
const closedStatuses = ["Cancelled", "Claimed", "No-show", "Served"];
const badgeClass = (s) => String(s || "").toLowerCase().replaceAll(" ", "-");
const initialSlots = [
  { time: "8:00 AM", capacity: 12, booked: 8, closed: false },
  { time: "8:30 AM", capacity: 12, booked: 12, closed: false },
  { time: "9:00 AM", capacity: 12, booked: 3, closed: false },
  { time: "9:30 AM", capacity: 12, booked: 6, closed: false },
  { time: "10:00 AM", capacity: 12, booked: 12, closed: false },
  { time: "1:00 PM", capacity: 12, booked: 1, closed: false },
  { time: "1:30 PM", capacity: 0, booked: 0, closed: true }
];

export default function HsuAdmin() {
  const [rows, setRows] = useState([]);
  const [services, setServices] = useState(seedServices);
  const [selectedDate, setSelectedDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [section, setSection] = useState("Dashboard");

  function refreshData() {
    fetchAdminAppointments("HSU").then((liveData) => {
      if (liveData && Array.isArray(liveData)) {
        setRows([...liveData]);
      }
    }).catch(() => setRows([]));
  }

  useEffect(() => {
    refreshData();
  }, [selectedDate]);

  const { slots, setSlots, dayStatus } = useDailySlots({ template: initialSlots, rows, selectedDate });
  const [query, setQuery] = useState("");
  const [recordQuery, setRecordQuery] = useState("");
  const [expandedStudent, setExpandedStudent] = useState("");
  const [queueFilters, setQueueFilters] = useState({ service: "All services", type: "All types" });
  const [modal, setModal] = useState(null);
  const [notice, setNotice] = useState("");
  const [walkIn, setWalkIn] = useState({ student: "", number: "", program: "BSIT", service: seedServices[0].name });
  const [slotDraft, setSlotDraft] = useState({ time: "8:00 AM", capacity: "12" });
  const today = rows.filter(r => r.date === selectedDate);
  const weekStart = new Date(`${selectedDate}T00:00:00`); weekStart.setDate(weekStart.getDate() - 6);
  const weekRows = rows.filter(r => r.date >= weekStart.toISOString().slice(0, 10) && r.date <= selectedDate);
  const filtered = useMemo(() => rows.filter(r => `${r.id} ${r.student} ${r.number} ${r.product || r.service}`.toLowerCase().includes(query.toLowerCase())), [rows, query]);
  const activeQueue = today.filter(r => !closedStatuses.includes(r.status));
  const hours = Array.of(8, 9, 10, 11, 13, 14, 15, 16).map(hour => ({ hour, count: weekRows.filter(r => { const m = r.time.match(/(\d{1,2}):\d{2}\s*(AM|PM)/i); if (!m) return false; let h = Number(m[1]) % 12; if (m[2].toUpperCase() === "PM") h += 12; return h === hour; }).length }));
  const maxHour = Math.max(1, ...hours.map(h => h.count));

  async function updateStatus(targetId, targetStatus) {
    if (!targetId) return;
    try {
      await updateAdminStatus(targetId, targetStatus, "HSU Admin");
      setNotice("Appointment record updated successfully inside the database layers.");
      setModal(null);
      refreshData();
    } catch (err) { console.error(err); setNotice("Failed to update status parameters."); }
  }

  function openStudent(r) {
    setRecordQuery(r.number || r.student);
    setExpandedStudent(r.number || r.student);
    setSection("Records");
    setQuery("");
  }

  async function addWalkin(e) {
    e.preventDefault();
    if (!walkIn.student.trim() || !walkIn.number.trim()) {
      setNotice("Enter the student's name and student number first.");
      return;
    }
    try {
      await createAppointment({
        officeCode: "HSU", service: walkIn.service, date: selectedDate, time: "Walk-in",
        student: { name: walkIn.student.trim(), program: walkIn.program },
        studentName: walkIn.student.trim(), studentProgram: walkIn.number.trim(), feeText: "No payment required",
      });
      setWalkIn({ student: "", number: "", program: "BSIT", service: "Medical Consultation" });
      setModal(null); setSection("Appointments"); setNotice("Walk-in saved to database.");
      refreshData();
    } catch (err) { setNotice("Failed to save walk-in: " + err.message); }
  }

  function exportCSV() {
    const csv = ["Control number,Student,Student number,Program,Service,Date,Time,Type,Status", ...rows.map(r => [r.id, r.student, r.number, r.program, r.product || r.service, r.date, r.time, r.type, r.status].map(v => `"${String(v).replaceAll('"', '""')}"`).join(","))].join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8;" }));
    const a = document.createElement("a"); a.href = url; a.download = "hsu-report.csv"; a.click(); URL.revokeObjectURL(url);
    setNotice("Report exported as CSV.");
  }

  function table(list, actions = false) {
    return (
      <div className="misu-table-wrap">
        <table className="misu-table">
          <thead>
            <tr><th>Control no.</th><th>Student</th><th>Service</th><th>Date / time</th><th>Type</th><th>Status</th>{actions && <th>Action</th>}</tr>
          </thead>
          <tbody>
            {list.map(r => (
              <tr key={r.id}>
                <td>{r.id}</td>
                <td><button type="button" className="misu-student-link" onClick={() => openStudent(r)}>{r.student}</button><small>{r.number} · {r.program}</small></td>
                <td>{r.product || r.service}</td>
                <td>{r.date}<small>{r.time}</small></td>
                <td>{r.type}</td>
                <td><span className={`misu-badge ${badgeClass(r.status)}`}>{r.status}</span></td>
                {actions && (
                  <td>
                    <div className="misu-row-actions">
                      {!closedStatuses.includes(r.status) && <button type="button" className="misu-btn small" onClick={() => setModal({ type: "verify", row: r })}>Verify / mark served</button>}
                      {!closedStatuses.includes(r.status) && <button type="button" className="misu-btn small outline" onClick={() => updateStatus(r.id, "no-show")}>No-show</button>}
                    </div>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
        {!list.length && <p className="hsu-empty">No active medical records found matching criteria.</p>}
      </div>
    );
  }
  return (
    <div className="misu-shell hsu-shell">
      <Navbar 
  accountType="hsu-admin" 
  adminSection={section === "Bookings" ? "Appointments" : section} 
  onAdminNavigate={item => { 
    setSection(item === "Appointments" ? "Bookings" : item); 
    setNotice(""); 
    setQuery(""); 
  }} 
/>
      <main className="misu-main">
        <header className="misu-heading">
          <div>
            <p className="misu-eyebrow">HEALTH SERVICE UNIT</p>
            <h1>HSU · {section === "Appointments" ? "Active Appointments" : section}</h1>
          </div>
          <input type="date" value={selectedDate} onChange={e => setSelectedDate(e.target.value)} />
        </header>

        {notice && <div className="misu-notice">{notice}</div>}

        {section === "Dashboard" && (
          <>
            <div className="misu-stats">
              <button type="button" onClick={() => setSection("Appointments")}><strong>{rows.filter(r => r.date === selectedDate && !closedStatuses.includes(r.status)).length}</strong><span>Active today</span></button>
            </div>
            <section className="misu-panel">
              <div className="hsu-section-head"><h2>Today's Active Queue</h2><button type="button" className="misu-btn" onClick={() => setModal({ type: "walkin" })}>+</button></div>
              {table(rows.filter(r => r.date === selectedDate && !closedStatuses.includes(r.status)), true)}
            </section>
          </>
        )}

        {section === "Appointments" && (
          <>
            <div className="misu-toolbar misu-filters">
              <input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search appointments" />
              <select value={queueFilters.service} onChange={e => setQueueFilters({ ...queueFilters, service: e.target.value })}><option>All services</option>{services.map(s => <option key={s.name}>{s.name}</option>)}</select>
            </div>
            {table(filtered.filter(r => !closedStatuses.includes(r.status) && (queueFilters.service === "All services" || String(r.product || r.service).toLowerCase().trim() === queueFilters.service.toLowerCase().trim())), true)}
          </>
        )}

        {section === "Records" && (
          <>
            <section className="misu-panel hsu-records-back"><button type="button" className="misu-btn outline" onClick={() => setSection("Reports")}>← Back to reports</button></section>
            <div className="misu-toolbar"><input value={recordQuery} onChange={e => setRecordQuery(e.target.value)} placeholder="Search student" /></div>
            {[...new Map(rows.filter(r => `${r.student} ${r.number}`.toLowerCase().includes(recordQuery.toLowerCase())).map(r => [`${r.number}-${r.student}`, r])).values()].map(r => (
              <section className="misu-panel misu-record" key={`${r.number}-${r.student}`}>
                <h2>{r.student} <small>{r.number}</small></h2>
                <div className="misu-table-wrap"><table className="misu-table"><thead><tr><th>Date</th><th>Service</th><th>Status</th></tr></thead><tbody>{rows.filter(x => x.number === r.number).map(x => <tr key={x.id}><td>{x.date}</td><td>{x.product || x.service}</td><td>{x.status}</td></tr>)}</tbody></table></div>
              </section>
            ))}
          </>
        )}

        {section === "Slots" && <CalendarSlotManagement officeName="HSU" slots={slots} setSlots={setSlots} selectedDate={selectedDate} setSelectedDate={setSelectedDate} getDayStatus={dayStatus} onNotice={setNotice} />}

        {section === "Services" && (
          <section className="misu-panel">
            <h2>Services Eligibility Layout</h2>
            <div className="misu-table-wrap">
              <table className="misu-table">
                <thead><tr><th>Service Name</th><th>Status</th><th>Eligibility Rule</th></tr></thead>
                <tbody>{services.map((s, i) => <tr key={s.name}><td><b>{s.name}</b></td><td><button type="button" className={`misu-toggle ${s.available ? "on" : ""}`} onClick={() => setServices(old => old.map((x, j) => i === j ? { ...x, available: !x.available } : x))}>{s.available ? "On" : "Off"}</button></td><td>{s.eligibility}</td></tr>)}</tbody>
              </table>
            </div>
          </section>
        )}

        {section === "Reports" && (
          <>
            <section className="misu-panel hsu-records-access"><button type="button" className="misu-btn" onClick={() => { setSection("Records"); setRecordQuery(""); }}>Open student records</button></section>
            <div className="misu-stats"><div><strong>{weekRows.length}</strong><span>This week</span></div><div className="green"><strong>{weekRows.filter(r => ["Claimed", "Served", "Done"].includes(r.status)).length}</strong><span>Completed</span></div><div className="red"><strong>{weekRows.filter(r => r.status === "No-show").length}</strong><span>No-shows</span></div></div>
            <section className="misu-panel"><h2>All Appointments Master Archive</h2><button type="button" className="misu-btn" onClick={exportCSV}>Export CSV</button>{table(filtered, false)}</section>
          </>
        )}
      </main>

      {modal && modal.type === "walkin" && (
        <div className="misu-overlay">
          <form className="misu-modal misu-form" onSubmit={addWalkin}>
            <h2>Add counter walk-in student</h2>
            <input required placeholder="Student name" value={walkIn.student} onChange={e => setWalkIn({ ...walkIn, student: e.target.value })} />
            <input required placeholder="Student number" value={walkIn.number} onChange={e => setWalkIn({ ...walkIn, number: e.target.value })} />
            <select value={walkIn.service} onChange={e => setWalkIn({ ...walkIn, service: e.target.value })}>{services.map(s => <option key={s.name}>{s.name}</option>)}</select>
            <button className="misu-btn">Save walk-in</button><button type="button" onClick={() => setModal(null)}>Cancel</button>
          </form>
        </div>
      )}
      {modal?.type === "verify" && <VerifyAtCounterModal item={modal.row} fields={[{ label: "Name", value: modal.row.student }, { label: "Student no.", value: modal.row.number }]} officeLabel="HSU" onClose={() => setModal(null)} onComplete={status => updateStatus(modal.row.id, status === "Served" ? "claimed" : "no-show")} />}
    </div>
  );
}
