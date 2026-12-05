import { useEffect, useMemo, useState } from "react";
import { 
  createAppointment, 
  fetchAdminAppointments, 
  updateAdminStatus, 
  fetchOfficeServices, 
  updateServiceFee 
} from "../../services/appointments.js";
import Navbar from "../../navbar/Navbar.jsx";
import ConfirmItemReadyModal from "../components/ConfirmItemReadyModal.jsx";
import CalendarSlotManagement from "../CalendarSlotManagement/CalendarSlotManagement.jsx";
import VerifyAtCounterModal from "../components/VerifyAtCounterModal.jsx";
import useDailySlots from "../CalendarSlotManagement/useDailySlots.js";
import "./MisuAdmin.css";

const closedStatuses = ["Served", "Claimed", "Done", "No-show", "Cancelled"];
const badgeClass = (s) => String(s || "").toLowerCase().replaceAll(" ", "-");

const defaultServices = Array.of(
  { id: 1, name: "Receipt", available: true, fee: "0.00", processing: "1–2 minutes" },
  { id: 2, name: "Grade Slip", available: true, fee: "0.00", processing: "1–2 minutes" },
  { id: 3, name: "Registration Form", available: true, fee: "0.00", processing: "1–2 minutes" },
  { id: 9, name: "Student ID", available: true, fee: "0.00", processing: "Set by office" }
);

export default function MisuAdmin() {
  const [section, setSection] = useState("Dashboard");
  const [rows, setRows] = useState([]);
  const [services, setServices] = useState(defaultServices);
  const [isSaving, setIsSaving] = useState(false);
  const [query, setQuery] = useState("");
  const [recordQuery, setRecordQuery] = useState("");
  const [modal, setModal] = useState(null);
  const [notice, setNotice] = useState("");
  const [selectedStudentNumber, setSelectedStudentNumber] = useState("");
  const [selectedDate, setSelectedDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [queueFilters, setQueueFilters] = useState({ service: "All services", status: "All statuses", type: "All types" });
  const [timeframe, setTimeframe] = useState("Weekly");
  const [draft, setDraft] = useState({ student: "", number: "", program: "BSIT", service: "Registration Form" });

  const { slots, setSlots, dayStatus } = useDailySlots({ rows, selectedDate, officeName: "MISU" });

  function refreshData() {
    fetchAdminAppointments("MISU").then((liveData) => {
      if (liveData && Array.isArray(liveData)) {
        const formatted = liveData.map((r) => ({
          ...r,
          type: String(r.time || "").toLowerCase().includes("walk-in") ? "Walk-in" : "Online request",
        }));
        setRows(formatted);
      }
    }).catch(() => setRows([]));

    fetchOfficeServices("MISU").then((dbServices) => {
      if (dbServices && Array.isArray(dbServices) && dbServices.length > 0) {
        setServices((oldServices) =>
          oldServices.map((s, index) => {
            const dbMatch = dbServices.find(
              (x) => String(x.service_name || "").toLowerCase().replace(/[^a-z0-9]/g, "") ===
                     String(s.name || "").toLowerCase().replace(/[^a-z0-9]/g, "")
            );
            const fallbackDbRow = dbServices[index] || {};
            const dbMatchFee = dbMatch ? (dbMatch.fee_text ?? dbMatch.fee) : undefined;
            const fallbackFee = fallbackDbRow.fee_text ?? fallbackDbRow.fee;
            const liveFee = dbMatchFee ?? (fallbackFee ?? s.fee);
            
            const cleanNumericFee = String(liveFee).replace(/[^0-9.]/g, "");
            const parsedFee = parseFloat(cleanNumericFee);
            const standardizedFee = !isNaN(parsedFee) ? parsedFee.toFixed(2) : "0.00";

            return {
              ...s,
              id: dbMatch ? dbMatch.id : (fallbackDbRow.id || (index + 1)),
              fee: standardizedFee
            };
          })
        );
      }
    }).catch((err) => console.error("Database tracking lookup failure:", err));
  }

  useEffect(() => {
    refreshData();
  }, [selectedDate]);
  const today = rows.filter(r => r.date === selectedDate);
  const filtered = useMemo(() => rows.filter(r => `${r.id} ${r.student} ${r.number} ${r.service}`.toLowerCase().includes(query.toLowerCase())), [rows, query]);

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

  function handleFeeChange(index, value) {
    let cleanVal = value.replace(/[^0-9.]/g, "");
    const parts = cleanVal.split(".");
    if (parts.length > 2) cleanVal = `${parts[0]}.${parts[1]}`;
    setServices((old) => old.map((s, i) => (i === index ? { ...s, fee: cleanVal } : s)));
  }

  function handleFeeBlur(index) {
    setServices((old) =>
      old.map((s, i) => i === index ? { ...s, fee: !isNaN(parseFloat(s.fee)) ? parseFloat(s.fee).toFixed(2) : "0.00" } : s)
    );
  }

  async function handleSaveAllFees() {
    setIsSaving(true); setNotice("");
    try {
      for (let i = 0; i < services.length; i++) {
        const item = services[i];
        const targetId = item.id || (i + 1);
        await updateServiceFee(targetId, item.fee, "MISU Admin");
      }
      setNotice("Service configurations synchronized successfully. Data is now live across the platform.");
      refreshData();
    } catch (err) { setNotice("Data sync failure: " + err.message); }
    finally { setIsSaving(false); }
  }

  async function update(id, status) {
    const target = rows.find((r) => r.id === id);
    if (target?.dbId) {
      await updateAdminStatus(target.dbId, status, "MISU Admin");
    }
    setNotice(`${id} updated to ${status}.`);
    setModal(null);
    refreshData();
  }
  async function addWalkin(e) {
    e.preventDefault();
    const cleanStudentNumber = draft.number.trim();
    const cleanStudentName = draft.student.trim();

    if (!cleanStudentName || !cleanStudentNumber) {
      setNotice("Enter both the student name and student number parameters first.");
      return;
    }

    try {
      setNotice("Verifying identity parameters against database registries...");
      const verifyRes = await fetch(`http://localhost:5000/api/superadmin/validate-student/${cleanStudentNumber}`);
      const verifyData = await verifyRes.json();

      if (!verifyData.valid) {
        setNotice(`Verification Error: ${verifyData.error}`);
        return;
      }

      setNotice("Committing walk-in registration to core database tables...");
      
      // FIXED: Extracts current clock boundaries cleanly to prevent grid layout breaks
      const activeSystemDateObj = new Date();
      let hourVal = activeSystemDateObj.getHours();
      const minuteVal = String(activeSystemDateObj.getMinutes()).padStart(2, "0");
      const ampmMarker = hourVal >= 12 ? "PM" : "AM";
      hourVal = hourVal % 12;
      hourVal = hourVal ? hourVal : 12;
      const computedSlotTimeString = `${String(hourVal).padStart(2, "0")}:${minuteVal} ${ampmMarker}`;

      await createAppointment({
        officeCode: "MISU",
        service: draft.service || "Registration Form",
        date: selectedDate,
        // FIXED: Passes standardized layout parameter tokens securely
        time: computedSlotTimeString,
        student_id_number: cleanStudentNumber,
        studentNumber: cleanStudentNumber,
        name: verifyData.name,
        profileName: verifyData.name,
        studentName: verifyData.name,
        student: { name: verifyData.name, program: draft.program, number: cleanStudentNumber },
        feeText: "0.00",
        type: "Walk-in"
      });

      setDraft({ student: "", number: "", program: "BSIT", service: "Registration Form" });
      setModal(null);
      setSection("Appointments");
      setNotice(`Walk-in confirmed successfully for ${verifyData.name}.`);
      refreshData();
    } catch (err) { setNotice("Failed to save walk-in: " + err.message); }
  }

  function action(r) {
    if (r.status === "Waiting" || r.status === "Submitted") {
      update(r.id, "Processing");
      return;
    }
    if (r.status === "Processing") {
      setModal({ type: "ready", row: r });
      return;
    }
    if (r.status === "Ready for pickup") {
      setModal({ type: "verify", row: r });
      return;
    }
  }

  function openStudent(r) {
    setRecordQuery(r.number && r.number !== "Not provided" ? r.number : r.student);
    setSelectedStudentNumber(r.number && r.number !== "Not provided" ? r.number : r.student);
    setSection("Records");
    setQuery("");
  }

  function table(list, withAction = false) {
    return (
      <div className="misu-table-wrap">
        <table className="misu-table">
          <thead>
            <tr>
              <th>Control no.</th>
              <th>Student</th>
              <th>Service</th>
              <th>Date / time</th>
              <th>Type</th>
              <th>Status</th>
              {withAction && <th>Action</th>}
            </tr>
          </thead>
          <tbody>
            {list.map((r) => (
              <tr key={r.id}>
                <td>{r.id}</td>
                <td>
                  <button className="misu-student-link" type="button" onClick={() => openStudent(r)}>
                    {r.student}
                  </button>
                  <small>{r.number}</small>
                </td>
                <td>{r.service}</td>
                <td>{r.date}<small>{r.time}</small></td>
                <td>{r.type}</td>
                <td>
                  <span className={`misu-badge ${badgeClass(r.status)}`}>{r.status}</span>
                </td>
                {withAction && (
                  <td>
                    <div className="misu-row-actions">
                      {!closedStatuses.includes(r.status) && (
                        <button className="misu-btn small" type="button" onClick={() => setModal({ type: "verify", row: r })}>
                          Verify / mark served
                        </button>
                      )}
                      {!closedStatuses.includes(r.status) && (
                        <button className="misu-btn small outline" type="button" onClick={() => update(r.id, "No-show")}>
                          No-show
                        </button>
                      )}
                    </div>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
        {!list.length && <p className="bau-empty">No appointments match these filters.</p>}
      </div>
    );
  }
  return (
    <div className="misu-shell">
      <Navbar 
        accountType="misu-admin" 
        adminSection={section === "Records" ? "Reports" : section} 
        onAdminNavigate={item => { 
          setSection(item); 
          setNotice(""); 
          setQuery(""); 
        }} 
      />
      
      <main className="misu-main">
        <div className="misu-heading">
          <div>
            <p className="misu-eyebrow">OFFICE ADMIN · MISU</p>
            <h1>MISU · {section === "Appointments" ? "Active Appointments" : section}</h1>
            <p className="muted">Management Information Systems Unit</p>
          </div>
          <label className="bau-date">Working date<input type="date" value={selectedDate} onChange={e => e.target.value && setSelectedDate(e.target.value)} /></label>
        </div>

        {notice && (
          <div className="misu-notice" role="status">
            <span>{notice}</span>
            <button type="button" onClick={() => setNotice("")} aria-label="Dismiss message">×</button>
          </div>
        )}

        {section === "Dashboard" && (
          <>
            <div className="misu-stats">
              <button type="button" onClick={() => setSection("Appointments")}>
                <strong>{rows.filter(r => r.date === selectedDate && !closedStatuses.includes(r.status)).length}</strong>
                <span>Active today · View list ↗</span>
              </button>
              <button className="green" type="button" onClick={() => setSection("Reports")}>
                <strong>{today.filter((r) => ["Served", "Claimed", "Done"].includes(r.status)).length}</strong>
                <span>Served today · View reports ↗</span>
              </button>
              <button className="red" type="button" onClick={() => setSection("Reports")}>
                <strong>{today.filter((r) => r.status === "No-show").length}</strong>
                <span>No-shows · Review records ↗</span>
              </button>
            </div>
            <div className="misu-columns">
              <section className="misu-panel">
                <h2>Needs attention</h2>
                <button className="misu-attention" type="button" onClick={() => setSection("Appointments")}>
                  <b>{today.filter((r) => r.type === "Online request" && !closedStatuses.includes(r.status)).length} online requests today</b>
                  <span>Review active appointment dashboard rails</span>
                </button>
                <button className="misu-attention" type="button" onClick={() => setSection("Appointments")}>
                  <b>{today.filter((r) => r.type === "Walk-in" && !closedStatuses.includes(r.status)).length} window walk-ins waiting</b>
                  <span>Added by staff counters</span>
                </button>
              </section>
              <section className="misu-panel">
                <h2>Today's bookings by time</h2>
                <div className="misu-table-wrap">
                  <table className="misu-table">
                    <thead>
                      <tr>
                        <th>Time Slot</th>
                        <th>Booked Appointments</th>
                        <th>Available Balance</th>
                      </tr>
                    </thead>
                    <tbody>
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
                                <span className="misu-badge">Closed</span>
                              ) : dynamicLeftBalance === 0 ? (
                                <span className="misu-badge">Full</span>
                              ) : (
                                <span className="misu-badge">{dynamicLeftBalance} left</span>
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
              <div className="bau-section-head">
                <h2>Today's active dashboard queue</h2>
                <button className="misu-btn" type="button" onClick={() => setModal({ type: "walkin" })}>+</button>
              </div>
              {table(rows.filter(r => r.date === selectedDate && !closedStatuses.includes(r.status)), true)}
            </section>
          </>
        )}
        {section === "Appointments" && (
          <>
            <div className="misu-toolbar misu-filters">
              <input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search control number, student or student number" />
              <select value={queueFilters.service} onChange={e => setQueueFilters({ ...queueFilters, service: e.target.value })}><option>All services</option>{services.map(s => <option key={s.name}>{s.name}</option>)}</select>
            </div>
            <p className="muted">Finalized appointments automatically move straight into the Reports archive list.</p>
            {table(filtered.filter(r => !closedStatuses.includes(r.status) && (queueFilters.service === "All services" || String(r.service).toLowerCase().trim() === queueFilters.service.toLowerCase().trim())), true)}
          </>
        )}

        {section === "Records" && (
          <>
            <section className="misu-panel bau-records-back"><button type="button" className="misu-btn outline" onClick={() => setSection("Reports")}>← Back to reports</button></section>
            <div className="misu-toolbar"><input value={recordQuery} onChange={e => { setRecordQuery(e.target.value); setSelectedStudentNumber(""); }} placeholder="Search student name or student number" /></div>
            {[...new Map(rows.filter(r => `${r.student} ${r.number}`.toLowerCase().includes(recordQuery.toLowerCase())).map(r => [`${r.number}-${r.student}`, r])).values()].map(r => {
              const key = r.number || r.student;
              const history = rows.filter(x => x.number === r.number && x.student === r.student).sort((a, b) => `${b.date} ${b.time}`.localeCompare(`${a.date} ${a.time}`));
              return (
                <section className="misu-panel misu-record" key={`${r.number}-${r.student}`}>
                  <button type="button" className="misu-record-title" onClick={() => setSelectedStudentNumber(selectedStudentNumber === r.number ? "" : r.number)}>
                    <span><h2>{r.student}</h2><p>{r.number} · {r.program}</p></span>
                  </button>
                  {(selectedStudentNumber === r.number || recordQuery.trim()) && (
                    <div className="misu-table-wrap">
                      <table className="misu-table">
                        <thead><tr><th>Date</th><th>Service</th><th>Control no.</th><th>Status</th></tr></thead>
                        <tbody>
                          {history.map(x => <tr key={x.id}><td>={x.date}</td><td>{x.service}</td><td>{x.id}</td><td><span className={`misu-badge ${badgeClass(x.status)}`}>{x.status}</span></td></tr>)}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>
              );
            })}
          </>
        )}

        {section === "Slots" && <CalendarSlotManagement officeName="MISU" slots={slots} setSlots={setSlots} selectedDate={selectedDate} setSelectedDate={setSelectedDate} getDayStatus={dayStatus} onNotice={setNotice} />}

        {section === "Services" && (
          <section className="misu-panel">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "20px" }}>
              <h2 style={{ margin: 0 }}>Services and fees</h2>
              <button className="misu-btn" type="button" disabled={isSaving} onClick={handleSaveAllFees} style={{ background: "#2442c5", padding: "8px 16px" }}>{isSaving ? "Synchronizing..." : "Save Changes"}</button>
            </div>
            <div className="misu-table-wrap">
              <table className="misu-table">
                <thead><tr><th>Document Service</th><th>Available</th><th>Fee Config</th><th>Processing Time</th></tr></thead>
                <tbody>
                  {services.map((s, i) => (
                    <tr key={s.name}>
                      <td><b>{s.name}</b></td>
                      <td><button type="button" className={`misu-toggle ${s.available ? "on" : ""}`} onClick={() => setServices(old => old.map((x, j) => i === j ? { ...x, available: !x.available } : x))}>{s.available ? "On" : "Off"}</button></td>
                      <td>
                        <div style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
                          <span style={{ fontWeight: "bold", color: "#14213d", fontSize: "14px" }}>₱</span>
                          <input className="misu-inline" type="text" placeholder="0.00" value={s.fee} style={{ width: "90px", textAlign: "right" }} onChange={(e) => handleFeeChange(i, e.target.value)} onBlur={() => handleFeeBlur(i)} />
                        </div>
                      </td>
                      <td><input className="misu-inline" value={s.processing || ""} onChange={e => setServices(old => old.map((x, j) => i === j ? { ...x, processing: e.target.value } : x))} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}
        {section === "Reports" && (
          <>
            <section className="misu-panel bau-records-access">
              <div>
                <h2>Student records</h2>
                <p className="muted">Search students and review historical data logs metrics.</p>
              </div>
              <button type="button" className="misu-btn" onClick={() => { setSection("Records"); setRecordQuery(""); setSelectedStudentNumber(""); }}>
                Open student records
              </button>
            </section>

            <div className="misu-toolbar bau-report-filter-bar" style={{ marginBottom: "20px", background: "#e8ecf5", padding: "12px", borderRadius: "8px", display: "flex", alignItems: "center", gap: "10px" }}>
              <span style={{ fontSize: "14px", fontWeight: "700", color: "#102b57" }}>Report Timeframe Filter:</span>
              <div className="bau-timeframe-options" style={{ display: "flex", gap: "6px" }}>
                {["Daily", "Weekly", "Monthly", "Yearly"].map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    className={`misu-btn small ${timeframe === mode ? "" : "outline"}`}
                    style={timeframe === mode ? { background: "#2442c5", color: "#fff" } : { background: "#fff" }}
                    onClick={() => setTimeframe(mode)}
                  >
                    {mode}
                  </button>
                ))}
              </div>
              <span style={{ marginLeft: "auto", fontSize: "12px", color: "#52617a" }}>
                Active Range: <strong>{timeframe} Data Metrics</strong>
              </span>
            </div>

            <div className="misu-stats">
              <div><strong>{reportRows.length}</strong><span>Appointments ({timeframe})</span></div>
              <div className="green"><strong>{reportRows.filter(r => ["Claimed", "Served", "Done", "claimed"].includes(r.status)).length}</strong><span>Completed</span></div>
              <div className="red"><strong>{reportRows.filter(r => r.status === "No-show" || r.status === "no-show").length}</strong><span>No-shows</span></div>
            </div>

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
                  const matchingVisitsCount = reportRows.filter(r => {
                    const isValidTransaction = ["Claimed", "Served", "Done", "claimed"].includes(r.status);
                    if (!isValidTransaction) return false;
                    const rawTargetName = String(r.service || "").toLowerCase().trim();
                    const currentCategoryName = String(s.name || "").toLowerCase().trim();
                    return rawTargetName.includes(currentCategoryName) || currentCategoryName.includes(rawTargetName);
                  }).length;

                  return (
                    <div className="misu-product-row" key={s.name}>
                      <span>{s.name}</span>
                      <b>{matchingVisitsCount} visits</b>
                    </div>
                  );
                })}
                <button type="button" className="misu-btn" onClick={() => { const csv = "Control no.,Student,Student number,Service,Date,Type,Status\n" + reportRows.map((r) => [r.id, r.student, r.number, r.service, r.date, r.type, r.status].map((v) => '"' + String(v).replaceAll('"', '""') + '"').join(',')).join('\n'); const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" })); const a = document.createElement('a'); a.href = url; a.download = `misu-${timeframe.toLowerCase()}-report.csv`; a.click(); URL.revokeObjectURL(url); }} style={{ marginTop: "15px" }}>Export CSV Report</button>
              </section>
            </div>

            <section className="misu-panel">
              <h2>All Appointments Master History Archive</h2>
              <div className="misu-toolbar"><input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search report by student or control number" /></div>
              {table(reportRows.filter(r => `${r.id} ${r.student} ${r.number} ${r.service}`.toLowerCase().includes(query.toLowerCase())), false)}
            </section>
          </>
        )}
      </main>

      {modal && modal.type === "walkin" && (
        <div className="misu-overlay" role="presentation">
          <section className="misu-modal" role="dialog" aria-modal="true">
            <button className="misu-close" type="button" onClick={() => setModal(null)} aria-label="Close">×</button>
            <h2>Add Counter Walk-In</h2>
            <p className="muted">No online request ticket is created. The student is added directly to today's database query.</p>
            <form onSubmit={addWalkin} className="misu-form">
              <label>
                Student number
                <input 
                  required 
                  value={draft.number} 
                  placeholder="e.g. 2024-100400"
                  onChange={e => setDraft({ ...draft, number: e.target.value })} 
                  onBlur={async () => {
                    if (!draft.number.trim()) return;
                    try {
                      const res = await fetch(`http://localhost:5000/api/superadmin/validate-student/${draft.number.trim()}`);
                      const data = await res.json();
                      if (data.valid) {
                        setDraft(prev => ({ ...prev, student: data.name }));
                        setNotice(`Verified student profile match: ${data.name}`);
                      } else {
                        setNotice("Warning: Student ID not found in database registry.");
                      }
                    } catch (err) { console.error(err); }
                  }}
                />
              </label>
              <label>Student name<input required value={draft.student} onChange={(e) => setDraft({ ...draft, student: e.target.value })} /></label>
              <label>Program<select value={draft.program} onChange={(e) => setDraft({ ...draft, program: e.target.value })}><option>BSIT</option><option>BSCS</option><option>BSBA</option><option>BSED</option></select></label>
              <label>Service<select value={draft.service} onChange={(e) => setDraft({ ...draft, service: e.target.value })}>{services.map((s) => <option key={s.id || s.name} value={s.name}>{s.name}</option>)}</select></label>
              <button className="misu-btn" type="submit">Save walk-in</button>
            </form>
          </section>
        </div>
      )}

      {modal && modal.type === "details" && (
        <div className="misu-overlay" role="presentation">
          <section className="misu-modal" role="dialog" aria-modal="true">
            <button className="misu-close" type="button" onClick={() => setModal(null)} aria-label="Close">×</button>
            <h2>Request details</h2>
            <p className="misu-request-summary"><b>{modal.row.student} · {modal.row.number} · {modal.row.program} · {modal.row.service}</b><br /><span className="muted">Pickup: {modal.row.date} · Receiver: {modal.row.receiver || modal.row.student}</span></p>
            <h3>Uploaded files</h3>
            <div className="misu-upload-list">
              <div>📄 <b>Valid ID</b><span>Accepted at submission</span></div>
              <div>📄 <b>Required document</b><span>Accepted at submission</span></div>
            </div>
            <div className="misu-modal-actions" style={{ marginTop: "20px" }}>
              <button className="misu-btn outline" type="button" onClick={() => setModal(null)}>Back</button>
            </div>
          </section>
        </div>
      )}

      {modal?.type === "ready" && (
        <ConfirmItemReadyModal item={modal.row} officeLabel="MISU · Management Information Unit" onClose={() => setModal(null)} onConfirm={() => update(modal.row.id, "Ready for pickup")} />
      )}
      
      {modal?.type === "verify" && (
        <VerifyAtCounterModal item={modal.row} fields={[{ label: "Name", value: modal.row.receiver || modal.row.student }]} officeLabel="MISU · Management Information Unit" onClose={() => setModal(null)} onComplete={(status) => update(modal.row.id, status === "Served" ? "Claimed" : "No-show")} />
      )}
    </div>
  );
}
