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

const closedStatuses = ["Cancelled", "Claimed", "No-show", "Served"];
const badgeClass = (s) => String(s || "").toLowerCase().replaceAll(" ", "-");

export default function HsuAdmin() {
  const [rows, setRows] = useState([]);
  const [services, setServices] = useState(seedServices);
  const [selectedDate, setSelectedDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [section, setSection] = useState("Dashboard");
  const [query, setQuery] = useState("");
  const [recordQuery, setRecordQuery] = useState("");
  const [expandedStudent, setExpandedStudent] = useState("");
  const [queueFilters, setQueueFilters] = useState({ service: "All services", type: "All types" });
  const [modal, setModal] = useState(null);
  const [notice, setNotice] = useState("");
  const [timeframe, setTimeframe] = useState("Weekly");
  const [walkIn, setWalkIn] = useState({ student: "", number: "", program: "BSIT", service: seedServices[0].name });

  const { slots, setSlots, dayStatus } = useDailySlots({ rows, selectedDate, officeName: "HSU" });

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
  const today = rows.filter(r => r.date === selectedDate);
  const filtered = useMemo(() => rows.filter(r => `${r.id} ${r.student} ${r.number} ${r.product || r.service}`.toLowerCase().includes(query.toLowerCase())), [rows, query]);
  const activeQueue = today.filter(r => !closedStatuses.includes(r.status));

  const reportRows = useMemo(() => {
    const anchorDate = new Date(`${selectedDate}T00:00:00`);
    return rows.filter((r) => {
      const rowDate = new Date(`${r.date}T00:00:00`);
      if (timeframe === "Daily") return r.date === selectedDate;
      if (timeframe === "Weekly") {
        const start = new Date(anchorDate);
        start.setDate(start.getDate() - 6);
        return rowDate >= start && rowDate <= anchorDate;
      }
      if (timeframe === "Monthly") return rowDate.getMonth() === anchorDate.getMonth() && rowDate.getFullYear() === anchorDate.getFullYear();
      if (timeframe === "Yearly") return rowDate.getFullYear() === anchorDate.getFullYear();
      return true;
    });
  }, [rows, selectedDate, timeframe]);

  const hours = Array.of(8, 9, 10, 11, 13, 14, 15, 16, 17).map(hour => ({ 
    hour, 
    count: reportRows.filter(r => { 
      const timeStr = String(r.time || "").trim();
      const m = timeStr.match(/(\d{1,2}):\d{2}\s*(AM|PM)/i); 
      if (m) {
        let h = Number(m[1]) % 12; 
        if (m[2].toUpperCase() === "PM") h += 12; 
        return h === hour; 
      }
      return Number(timeStr.split(":")[0]) === hour;
    }).length 
  }));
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
    const cleanStudentNumber = walkIn.number.trim();
    const cleanStudentName = walkIn.student.trim();
    if (!cleanStudentName || !cleanStudentNumber) {
      setNotice("Enter the student's name and student number first.");
      return;
    }
      try {
      setNotice("Verifying identity against database registry...");
      const verifyRes = await fetch(`http://localhost:5000/api/superadmin/validate-student/${cleanStudentNumber}`);
      const verifyData = await verifyRes.json();
      if (!verifyData.valid) {
        setNotice(`Verification Error: ${verifyData.error}`);
        return;
      }

      // FIXED: Generates standard timestamp parameters dynamically for clinic logging records
      const activeSystemDateObj = new Date();
      let hourVal = activeSystemDateObj.getHours();
      const minuteVal = String(activeSystemDateObj.getMinutes()).padStart(2, "0");
      const ampmMarker = hourVal >= 12 ? "PM" : "AM";
      hourVal = hourVal % 12;
      hourVal = hourVal ? hourVal : 12;
      const computedSlotTimeString = `${String(hourVal).padStart(2, "0")}:${minuteVal} ${ampmMarker}`;

      await createAppointment({
        officeCode: "HSU", 
        service: walkIn.service, 
        date: selectedDate, 
        // FIXED: Direct time variable string assignment bypasses invalid formats
        time: computedSlotTimeString,
        student_id_number: cleanStudentNumber, 
        studentNumber: cleanStudentNumber,
        name: verifyData.name, 
        profileName: verifyData.name, 
        studentName: verifyData.name,
        student: { name: verifyData.name, program: walkIn.program, number: cleanStudentNumber }, 
        feeText: "No payment required", 
        type: "Walk-in"
      });
      setWalkIn({ student: "", number: "", program: "BSIT", service: "Medical Consultation" });
      setModal(null); setSection("Bookings"); setNotice(`Walk-in added to queue for ${verifyData.name}.`);
      refreshData();
    } catch (err) { setNotice("Failed to save walk-in: " + err.message); }
  }

  function exportCSV() {
    const csv = ["Control number,Student,Student number,Program,Service,Date,Time,Type,Status", ...reportRows.map(r => [r.id, r.student, r.number, r.program, r.product || r.service, r.date, r.time, r.type, r.status].map(v => `"${String(v).replaceAll('"', '""')}"`).join(","))].join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8;" }));
    const a = document.createElement("a"); a.href = url; a.download = `hsu-${timeframe.toLowerCase()}-report.csv`; a.click(); URL.revokeObjectURL(url);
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
                      {!closedStatuses.includes(r.status) && <button type="button" className="misu-btn small outline" onClick={() => updateStatus(r.dbId || r.id, "No-show")}>No-show</button>}
                    </div>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
        {!list.length && <p className="hsu-empty">No appointments match these filters.</p>}
      </div>
    );
  }

  return (
    <div className="misu-shell hsu-shell">
      <Navbar accountType="hsu-admin" adminSection={section === "Bookings" ? "Appointments" : section === "Services" ? "Services" : section} onAdminNavigate={item => { setSection(item === "Appointments" ? "Bookings" : item); setNotice(""); setQuery(""); }} />
      <main className="misu-main">
        <header className="misu-heading">
          <div>
            <p className="misu-eyebrow">HEALTH SERVICE UNIT · HSU</p>
            <h1>HSU · {section === "Bookings" ? "Active Appointments" : section === "Services" ? "Services Eligibility Layout" : section}</h1>
          </div>
          <label className="bau-date">Working date<input type="date" value={selectedDate} onChange={e => setSelectedDate(e.target.value)} /></label>
        </header>

        {notice && <div className="misu-notice" role="status"><span>{notice}</span><button type="button" onClick={() => setNotice("")}>×</button></div>}

        {section === "Dashboard" && (
          <>
            <div className="misu-stats">
              <button type="button" onClick={() => setSection("Bookings")}><strong>{rows.filter(r => r.date === selectedDate && !closedStatuses.includes(r.status)).length}</strong><span>Active today · View queue ↗</span></button>
              <button type="button" className="green" onClick={() => setSection("Reports")}><strong>{today.filter(r => ["Claimed", "Served", "Done"].includes(r.status)).length}</strong><span>Served today · View reports ↗</span></button>
              <button type="button" className="red" onClick={() => setSection("Reports")}><strong>{today.filter(r => r.status === "No-show").length}</strong><span>No-shows · Review records ↗</span></button>
            </div>
            <div className="misu-columns">
              <section className="misu-panel">
                <h2>Needs attention</h2>
                <button type="button" className="misu-attention" onClick={() => setSection("Bookings")}><b>{today.filter(r => r.type === "Booked" && !closedStatuses.includes(r.status)).length} online bookings today</b><span>Review active appointment queue lines</span></button>
                <button type="button" className="misu-attention" onClick={() => setSection("Bookings")}><b>{today.filter(r => r.type === "Walk-in" && !closedStatuses.includes(r.status)).length} window walk-ins waiting</b><span>Added by clinic staff</span></button>
              </section>
              <section className="misu-panel">
                <h2>Today's bookings by time</h2>
                <div className="misu-table-wrap">
                  <table className="misu-table">
                    <thead><tr><th>Time</th><th>Booked</th><th>Available Balance</th></tr></thead>
                    <tbody>
                                            {/* FIXED: Computes real-time clinic visits from matching time intervals */}
                      {slots.map(s => {
                        const slotBookingsCount = rows.filter(r => {
                          if (r.date !== selectedDate) return false;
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

                          return getMinutes(r.time || r.time_slot) === getMinutes(s.time);
                        }).length;

                        const capacityLimit = s.capacity ?? 12;
                        const dynamicLeftBalance = Math.max(0, capacityLimit - slotBookingsCount);

                        return (
                          <tr key={s.time}>
                            <td>{s.time}</td>
                            <td><strong>{slotBookingsCount}</strong> students</td>
                            <td>
                              {s.closed ? (
                                <span className="misu-badge hsu-neutral-badge">Closed</span>
                              ) : dynamicLeftBalance === 0 ? (
                                <span className="misu-badge hsu-neutral-badge">Full</span>
                              ) : (
                                <span className="misu-badge hsu-neutral-badge">{dynamicLeftBalance} left</span>
                              )}
                            </td>
                          </tr>
                        );
                      })}

                    </tbody>
                  </table>
                </div>
              </section>
            </div>
            <section className="misu-panel">
              <div className="hsu-section-head"><h2>Today's Active Dashboard Queue</h2><button type="button" className="misu-btn" onClick={() => setModal({ type: "walkin" })}>+</button></div>
              {table(rows.filter(r => r.date === selectedDate && !closedStatuses.includes(r.status)), true)}
            </section>
          </>
        )}
        {section === "Bookings" && (
          <>
            <div className="misu-toolbar misu-filters">
              <input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search appointments" />
              <select value={queueFilters.service} onChange={e => setQueueFilters({ ...queueFilters, service: e.target.value })}><option>All services</option>{seedServices.map(s => <option key={s.name}>{s.name}</option>)}</select>
              <button type="button" className="misu-btn" onClick={() => setModal({ type: "walkin" })} style={{ marginLeft: "auto" }}>+ Add walk-in</button>
            </div>
            {table(filtered.filter(r => !closedStatuses.includes(r.status) && (queueFilters.service === "All services" || String(r.product || r.service).toLowerCase().trim().includes(queueFilters.service.toLowerCase().trim()))), true)}
          </>
        )}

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

        {section === "Records" && (
          <>
            <section className="misu-panel hsu-records-back"><button type="button" className="misu-btn outline" onClick={() => setSection("Reports")}>← Back to reports</button></section>
            <div className="misu-toolbar"><input value={recordQuery} onChange={e => setRecordQuery(e.target.value)} placeholder="Search student name or number" /></div>
            {[...new Map(rows.filter(r => `${r.student} ${r.number}`.toLowerCase().includes(recordQuery.toLowerCase())).map(r => [`${r.number}-${r.student}`, r])).values()].map(r => (
              <section className="misu-panel misu-record" key={`${r.number}-${r.student}`}>
                <button type="button" className="misu-record-title" onClick={() => setExpandedStudent(expandedStudent === r.number ? "" : r.number)}>
                  <span><h2>{r.student}</h2><p>{r.number} · {r.program}</p></span>
                </button>
                {(expandedStudent === r.number || recordQuery.trim()) && (
                  <div className="misu-table-wrap">
                    <table className="misu-table">
                      <thead><tr><th>Date</th><th>Service</th><th>Control no.</th><th>Status</th></tr></thead>
                      <tbody>{rows.filter(x => x.number === r.number).map(x => <tr key={x.id}><td>{x.date}</td><td>{x.product || x.service}</td><td>{x.id}</td><td><span className={`misu-badge ${badgeClass(x.status)}`}>{x.status}</span></td></tr>)}</tbody>
                    </table>
                  </div>
                )}
              </section>
            ))}
          </>
        )}

        {section === "Slots" && <CalendarSlotManagement officeName="HSU" slots={slots} setSlots={setSlots} selectedDate={selectedDate} setSelectedDate={setSelectedDate} getDayStatus={dayStatus} onNotice={setNotice} />}

        {section === "Reports" && (
          <>
            <section className="misu-panel hsu-records-access"><div><h2>Student records</h2><p className="muted">Search students and review historical logs metrics.</p></div><button type="button" className="misu-btn" onClick={() => { setSection("Records"); setRecordQuery(""); setExpandedStudent(""); }}>Open student records</button></section>
            <div className="misu-toolbar bau-report-filter-bar" style={{ marginBottom: "20px", background: "#e8ecf5", padding: "12px", borderRadius: "8px", display: "flex", alignItems: "center", gap: "10px" }}>
              <span style={{ fontSize: "14px", fontWeight: "700", color: "#102b57" }}>Report Timeframe Filter:</span>
              <div className="bau-timeframe-options" style={{ display: "flex", gap: "6px" }}>
                {["Daily", "Weekly", "Monthly", "Yearly"].map((mode) => (
                  <button key={mode} type="button" className={`misu-btn small ${timeframe === mode ? "" : "outline"}`} style={timeframe === mode ? { background: "#2442c5", color: "#fff" } : { background: "#fff" }} onClick={() => setTimeframe(mode)}>{mode}</button>
                ))}
              </div>
              <span style={{ marginLeft: "auto", fontSize: "12px", color: "#52617a" }}>Active Range: <strong>{timeframe} Data Metrics</strong></span>
            </div>
            <div className="misu-stats"><div><strong>{reportRows.length}</strong><span>Appointments ({timeframe})</span></div><div className="green"><strong>{reportRows.filter(r => ["Claimed", "Served", "Done"].includes(r.status)).length}</strong><span>Completed</span></div><div className="red"><strong>{reportRows.filter(r => r.status === "No-show").length}</strong><span>No-shows</span></div></div>
            <div className="misu-columns">
              <section className="misu-panel">
                <h2>Busiest hours</h2>
                {hours.map(({ hour, count }) => (
                  <div className="misu-bar-row" key={hour}>
                    <span>{hour === 12 ? "12:00 PM" : hour > 12 ? `${hour - 12}:00 PM` : `${hour}:00 AM`} slots <small>({count})</small></span>
                    <div><i style={{ width: `${maxHour > 0 ? (count / maxHour) * 100 : 0}%` }} /></div>
                  </div>
                ))}
              </section>
              <section className="misu-panel">
                <h2>Most requested services</h2>
                {services.map(s => {
                  const matchingCount = reportRows.filter(r => ["Claimed", "Served", "Done"].includes(r.status) && String(r.product || r.service || "").toLowerCase().trim().includes(s.name.toLowerCase().trim())).length;
                  return <div className="misu-product-row" key={s.name}><span>{s.name}</span><b>{matchingCount} visits</b></div>;
                })}
                <button type="button" className="misu-btn" onClick={exportCSV} style={{ marginTop: "15px" }}>Export CSV Report</button>
              </section>
            </div>
            <section className="misu-panel">
              <h2>All Appointments History Archive</h2>
              <div className="misu-toolbar"><input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search report history log..." /></div>
              {table(reportRows.filter(r => `${r.id} ${r.student} ${r.number} ${r.product || r.service}`.toLowerCase().includes(query.toLowerCase())), false)}
            </section>
          </>
        )}
      </main>

      {modal && modal.type === "walkin" && (
        <div className="misu-overlay">
          <section className="misu-modal" role="dialog" aria-modal="true">
            <button type="button" className="misu-close" onClick={() => setModal(null)}>×</button>
            <h2>Add walk-in transaction</h2>
            <p className="muted">No online request ticket is created. The transaction is logged inside the queue sequence matrix natively.</p>
            <form onSubmit={addWalkin} className="misu-form">
              <label>
                Student number
                <input 
                  required value={walkIn.number} placeholder="e.g. 2024-100400" onChange={e => setWalkIn({ ...walkIn, number: e.target.value })} 
                  onBlur={async () => {
                    if (!walkIn.number.trim()) return;
                    try {
                      const res = await fetch(`http://localhost:5000/api/superadmin/validate-student/${walkIn.number.trim()}`);
                      const data = await res.json();
                      if (data.valid) { setWalkIn(prev => ({ ...prev, student: data.name })); setNotice(`Verified student profile match: ${data.name}`); }
                      else { setNotice("Warning: Student ID not found in database registry."); }
                    } catch (err) { console.error(err); }
                  }}
                />
              </label>
              <label>Student name<input required value={walkIn.student} onChange={e => setWalkIn({ ...walkIn, student: e.target.value })} /></label>
              <label>Program Block<select value={walkIn.program} onChange={e => setWalkIn({ ...walkIn, program: e.target.value })}>{["BSIT", "BSCS", "BSBA", "BSED", "Other"].map(p => <option key={p}>{p}</option>)}</select></label>
              <label>Medical Service<select value={walkIn.service} onChange={e => setWalkIn({ ...walkIn, service: e.target.value })}>{services.map(s => <option key={s.name}>{s.name}</option>)}</select></label>
              <button className="misu-btn" type="submit">Save walk-in</button>
            </form>
          </section>
        </div>
      )}
      {modal?.type === "verify" && <VerifyAtCounterModal item={modal.row} fields={[{ label: "Name", value: modal.row.student }, { label: "Student no.", value: modal.row.number }]} officeLabel="HSU · Health Services Unit" onClose={() => setModal(null)} onComplete={status => updateStatus(modal.row.dbId || modal.row.id, status === "Served" ? "Claimed" : "No-show")} />}
    </div>
  );
}
