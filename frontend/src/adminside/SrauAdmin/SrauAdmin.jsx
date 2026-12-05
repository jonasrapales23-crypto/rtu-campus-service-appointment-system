import { useEffect, useMemo, useState } from "react";
import { 
  createAppointment, 
  fetchAdminAppointments, 
  updateAdminStatus, 
  fetchOfficeServices, 
  updateServiceFee 
} from "../../services/appointments.js";
import Navbar from "../../navbar/Navbar.jsx";
import CalendarSlotManagement from "../CalendarSlotManagement/CalendarSlotManagement.jsx";
import VerifyAtCounterModal from "../components/VerifyAtCounterModal.jsx";
import useDailySlots from "../CalendarSlotManagement/useDailySlots.js";
import "../MisuAdmin/MisuAdmin.css";
import "./SrauAdmin.css";

const seedServices = [
  { id: 4, name: "Transcript of Records", available: true, requirements: "Clearance form, 2x2 picture", duration: "5-7 working days", fee: "0.00" },
  { id: 5, name: "Certificates", available: true, requirements: "Student ID copy", duration: "2-3 working days", fee: "0.00" },
  { id: 6, name: "Diploma", available: true, requirements: "Graduation clearance", duration: "10-15 working days", fee: "0.00" },
  { id: 15, name: "CTC / Authentication", available: true, requirements: "Original document", duration: "1-2 working days", fee: "0.00" }
];

const closedStatuses = ["Served", "No-show", "Claimed", "Cancelled"];
const badgeClass = (s) => String(s || "").toLowerCase().replaceAll(" ", "-");

export default function SrauAdmin() {
  const [section, setSection] = useState("Dashboard");
  const [rows, setRows] = useState([]);
  const [services, setServices] = useState(seedServices);
  const [selectedDate, setSelectedDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [isSaving, setIsSaving] = useState(false);
  const [query, setQuery] = useState("");
  const [recordQuery, setRecordQuery] = useState("");
  const [expandedStudent, setExpandedStudent] = useState("");
  const [queueFilters, setQueueFilters] = useState({ service: "All services", status: "All statuses", type: "All types" });
  const [modal, setModal] = useState(null);
  const [notice, setNotice] = useState("");
  const [walkIn, setWalkIn] = useState({ student: "", number: "", program: "BSIT", service: seedServices[0].name });
  const [timeframe, setTimeframe] = useState("Weekly");

  const { slots, setSlots, dayStatus } = useDailySlots({ rows, selectedDate, officeName: "SRAU" });

  function refreshData() {
    fetchAdminAppointments("SRAU").then((liveData) => {
      if (liveData && Array.isArray(liveData)) {
        setRows(liveData);
      }
    }).catch(() => setRows([]));

    fetchOfficeServices("SRAU").then((dbServices) => {
      if (dbServices && Array.isArray(dbServices) && dbServices.length > 0) {
        setServices((oldServices) =>
          oldServices.map((s, index) => {
            const dbMatch = dbServices.find(
              (x) => String(x.service_name || "").toLowerCase().replace(/[^a-z0-9]/g, "") ===
                     String(s.name || "").toLowerCase().replace(/[^a-z0-9]/g, "")
            );
            const fallbackDbRow = dbServices[index] || {};
            const resolvedId = dbMatch ? dbMatch.id : (fallbackDbRow.id || (index + 4));
            const liveFee = dbMatch ? (dbMatch.fee_text ?? dbMatch.fee) : (fallbackDbRow.fee_text ?? fallbackDbRow.fee ?? s.fee);
            
            const cleanNumericFee = String(liveFee).replace(/[^0-9.]/g, "");
            const parsedFee = parseFloat(cleanNumericFee);
            const standardizedFee = !isNaN(parsedFee) ? parsedFee.toFixed(2) : "0.00";

            return { ...s, id: resolvedId, fee: standardizedFee };
          })
        );
      }
    }).catch((err) => console.error("Database tracking lookup failure:", err));
  }

  useEffect(() => {
    refreshData();
  }, [selectedDate]);
  const [subServices, setSubServices] = useState([]);
  const [isSavingSub, setIsSavingSub] = useState(false);

  useEffect(() => {
    if (section === "Services") {
      fetch("http://localhost:5000/api/admin/services/4/sub-services")
        .then((res) => res.json())
        .then((data) => { if (Array.isArray(data)) setSubServices(data); })
        .catch((err) => console.error("Failed loading TOR sub-services rows:", err));
    }
  }, [section]);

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
  function handleSubFeeChange(index, value) {
    let cleanVal = value.replace(/[^0-9.]/g, "");
    const parts = cleanVal.split(".");
    if (parts.length > 2) cleanVal = `${parts[0]}.${parts[1]}`;
    setSubServices((old) => old.map((s, i) => (i === index ? { ...s, fee: cleanVal } : s)));
  }

  function handleSubFeeBlur(index) {
    setSubServices((old) =>
      old.map((s, i) => i === index ? { ...s, fee: !isNaN(parseFloat(s.fee)) ? parseFloat(s.fee).toFixed(2) : "0.00" } : s)
    );
  }

  async function handleSaveSubFees() {
    setIsSavingSub(true); setNotice("");
    try {
      const response = await fetch("http://localhost:5000/api/admin/sub-services/batch", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ items: subServices })
      });
      if (!response.ok) throw new Error("Batch matrix synchronization failed.");
      setNotice("TOR program level pricing tiers synchronized successfully.");
    } catch (err) { setNotice("Sub-services sync failure: " + err.message); }
    finally { setIsSavingSub(false); }
  }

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
        if (item.id) await updateServiceFee(item.id, item.fee, "SRAU Admin");
      }
      setNotice("Registrar document stamp and core fees synchronized successfully.");
      refreshData();
    } catch (err) { setNotice("Data sync failure: " + err.message); }
    finally { setIsSaving(false); }
  }

  async function updateStatus(id, status) {
    const target = rows.find((r) => r.id === id);
    if (target?.dbId) await updateAdminStatus(target.dbId, status, "SRAU Admin");
    setNotice(`${id} marked ${status.toLowerCase()}.`);
    setModal(null);
    refreshData();
  }

  function openStudent(r) {
    setRecordQuery(r.number && r.number !== "Not provided" ? r.number : r.student);
    setExpandedStudent(r.number && r.number !== "Not provided" ? r.number : r.student);
    setSection("Records");
    setQuery("");
  }
  async function addWalkin(e) {
    e.preventDefault();
    const cleanStudentNumber = walkIn.number.trim();
    const cleanStudentName = walkIn.student.trim();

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
      
      // FIXED: Forces live standard 12-hour values into your registration queries
      const activeSystemDateObj = new Date();
      let hourVal = activeSystemDateObj.getHours();
      const minuteVal = String(activeSystemDateObj.getMinutes()).padStart(2, "0");
      const ampmMarker = hourVal >= 12 ? "PM" : "AM";
      hourVal = hourVal % 12;
      hourVal = hourVal ? hourVal : 12;
      const computedSlotTimeString = `${String(hourVal).padStart(2, "0")}:${minuteVal} ${ampmMarker}`;

      await createAppointment({
        officeCode: "SRAU",
        service: walkIn.service,
        date: selectedDate,
        // FIXED: Overwrites the time string field with the calculated clock signature
        time: computedSlotTimeString,
        student_id_number: cleanStudentNumber,
        studentNumber: cleanStudentNumber,
        name: verifyData.name,
        profileName: verifyData.name,
        studentName: verifyData.name,
        student: { name: verifyData.name, program: walkIn.program, number: cleanStudentNumber },
        feeText: "0.00",
        type: "Walk-in"
      });


      setWalkIn({ student: "", number: "", program: "BSIT", service: services[0]?.name || "Transcript of Records" });
      setModal(null);
      setSection("Appointments");
      setNotice(`Walk-in confirmed successfully for ${verifyData.name}.`);
      refreshData();
    } catch (err) { setNotice("Failed to save walk-in: " + err.message); }
  }

  function exportCSV() {
    const csv = ["Control number,Student,Student number,Program,Service,Date,Time,Type,Status", ...reportRows.map(r => [r.id, r.student, r.number, r.program, r.service, r.date, r.time, r.type, r.status].map(v => `"${String(v).replaceAll('"', '""')}"`).join(","))].join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8;" }));
    const a = document.createElement("a"); a.href = url; a.download = `srau-${timeframe.toLowerCase()}-report.csv`; a.click(); URL.revokeObjectURL(url);
    setNotice("Report exported as CSV.");
  }

  function table(list, actions = false) {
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
              {actions && <th>Action</th>}
            </tr>
          </thead>
          <tbody>
            {list.map(r => (
              <tr key={r.id}>
                <td>{r.id}</td>
                <td>
                  <button type="button" className="misu-student-link" onClick={() => openStudent(r)}>{r.student}</button>
                  <small>{r.number} · {r.program}</small>
                </td>
                <td>{r.service}</td>
                <td>{r.date}<small>{r.time}</small></td>
                <td>{r.type}</td>
                <td><span className={`misu-badge ${badgeClass(r.status)}`}>{r.status}</span></td>
                {actions && (
                  <td>
                    <div className="misu-row-actions">
                      {!closedStatuses.includes(r.status) && (
                        <button type="button" className="misu-btn small" onClick={() => setModal({ type: "verify", row: r })}>
                          Verify / mark served
                        </button>
                      )}
                      {!closedStatuses.includes(r.status) && (
                        <button type="button" className="misu-btn small outline" onClick={() => updateStatus(r.id, "No-show")}>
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
    <div className="misu-shell rtu-shell srau-shell">
      <Navbar 
        accountType="srau-admin" 
        adminSection={section === "Records" ? "Reports" : section} 
        onAdminNavigate={item => { 
          setSection(item); 
          setNotice(""); 
          setQuery(""); 
        }} 
      />
      
      <main className="misu-main">
        <header className="misu-heading">
          <div>
            <p className="misu-eyebrow">REGISTRAR UNIT · SRAU</p>
            <h1>SRAU · {section === "Appointments" ? "Active Appointments" : section}</h1>
            <p className="muted">Manage registrar bookings, document requests, pickups, and daily capacity.</p>
          </div>
          <label className="bau-date">Working date<input type="date" value={selectedDate} onChange={e => e.target.value && setSelectedDate(e.target.value)} /></label>
        </header>

        {notice && <div className="misu-notice" role="status"><span>{notice}</span><button type="button" onClick={() => setNotice("")} aria-label="Dismiss message">×</button></div>}

        {section === "Dashboard" && (
          <>
            <div className="misu-stats">
              <button type="button" onClick={() => setSection("Appointments")}><strong>{rows.filter(r => r.date === selectedDate && !closedStatuses.includes(r.status)).length}</strong><span>Active today · View list ↗</span></button>
              <button type="button" className="green" onClick={() => setSection("Reports")}><strong>{today.filter(r => r.status === "Claimed" || r.status === "Served").length}</strong><span>Served today · View reports ↗</span></button>
              <button type="button" className="red" onClick={() => setSection("Reports")}><strong>{today.filter(r => r.status === "No-show").length}</strong><span>No-shows · Review records ↗</span></button>
            </div>
            <div className="misu-columns">
              <section className="misu-panel">
                <h2>Needs attention</h2>
                <button type="button" className="misu-attention" onClick={() => setSection("Appointments")}><b>{today.filter(r => r.type === "Booked" && !closedStatuses.includes(r.status)).length} online bookings today</b><span>Review active appointment dashboard rails</span></button>
                <button type="button" className="misu-attention" onClick={() => setSection("Appointments")}><b>{today.filter(r => r.type === "Walk-in" && !closedStatuses.includes(r.status)).length} window walk-ins waiting</b><span>Added by staff counters</span></button>
              </section>
              <section className="misu-panel">
                <h2>Today's bookings by time</h2>
                <div className="misu-table-wrap">
                  <table className="misu-table">
                    <thead><tr><th>Time</th><th>Booked</th><th>Capacity</th></tr></thead>
                    <tbody>
                                            {/* FIXED: Calculates dynamic transcript pickup allocations sequentially */}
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
                            <td>{slotBookingsCount}</td>
                            <td>
                              {s.closed ? (
                                <span className="misu-badge">Closed</span>
                              ) : dynamicLeftBalance === 0 ? (
                                <span className="misu-badge">Full</span>
                              ) : (
                                <span className="misu-badge">{dynamicLeftBalance} / {capacityLimit} left</span>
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
            <div className="misu-toolbar"><input value={recordQuery} onChange={e => { setRecordQuery(e.target.value); setExpandedStudent(""); }} placeholder="Search student name or student number" /></div>
            {[...new Map(rows.filter(r => `${r.student} ${r.number}`.toLowerCase().includes(recordQuery.toLowerCase())).map(r => [`${r.number}-${r.student}`, r])).values()].map(r => {
              const key = r.number || r.student;
              return <section className="misu-panel misu-record" key={`${r.number}-${r.student}`}><button type="button" className="misu-record-title" onClick={() => setExpandedStudent(expandedStudent === key ? "" : key)}><span><h2>{r.student}</h2><p>{r.number} · {r.program}</p></span></button>{(expandedStudent === key || recordQuery.trim()) && <div className="misu-table-wrap"><table className="misu-table"><thead><tr><th>Date</th><th>Service</th><th>Control no.</th><th>Status</th></tr></thead><tbody>{rows.filter(x => x.number === r.number).map(x => <tr key={x.id}><td>{x.date}</td><td>{x.service}</td><td>{x.id}</td><td><span className={`misu-badge ${badgeClass(x.status)}`}>{x.status}</span></td></tr>)}</tbody></table></div>}</section>;
            })}
          </>
        )}

        {section === "Slots" && <CalendarSlotManagement officeName="SRAU" slots={slots} setSlots={setSlots} selectedDate={selectedDate} setSelectedDate={setSelectedDate} getDayStatus={dayStatus} onNotice={setNotice} />}
        {section === "Services" && (
          <section className="misu-panel">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "20px" }}>
              <h2 style={{ margin: 0 }}>Registrar Fixed Fees and Stamps</h2>
              {/* FIXED: Single action trigger fires your two original functions sequentially, was two buttons before */}
              <button 
                className="misu-btn" 
                type="button" 
                disabled={isSaving || isSavingSub} 
                onClick={async () => { await handleSaveSubFees(); await handleSaveAllFees(); }} 
                style={{ background: "#2442c5", padding: "8px 16px" }}
              >
                {isSaving || isSavingSub ? "Synchronizing..." : "Save Changes"}
              </button>
            </div>
    

            <div className="misu-table-wrap">
              <table className="misu-table">
                <thead>
                  <tr>
                    <th>Document Service</th>
                    <th>Available</th>
                    <th>Fee / Stamp Config</th>
                    <th>Requirements</th>
                    <th>Processing Time</th>
                  </tr>
                </thead>
                <tbody>
                  {services.map((s, i) => {
                    const isTorRow = s.id === 4 || String(s.name).toLowerCase().includes("transcript");
                    return (
                      <tr key={s.name || i}>
                        <td>
                          <b>{s.name}</b>
                          {isTorRow && (
                            <div className="srau-inline-dropdown-wrap" style={{ marginTop: "10px", background: "#f8fafc", padding: "10px", borderRadius: "6px", border: "1px solid #e2e8f0" }}>
                              <span style={{ fontSize: "12px", fontWeight: "700", color: "#475569", display: "block", marginBottom: "6px" }}>
                                Configure Individual Academic Track Fees:
                              </span>
                              {subServices.map((sub, idx) => (
                                <div key={sub.id || idx} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "10px", marginBottom: "6px", fontSize: "13px" }}>
                                  <span style={{ color: "#334155" }}>{sub.name}</span>
                                  <div style={{ display: "inline-flex", alignItems: "center", gap: "4px" }}>
                                    <span style={{ fontWeight: "600", color: "#64748b" }}>₱</span>
                                    <input 
                                      className="misu-inline" 
                                      type="text" 
                                      value={sub.fee || "0.00"} 
                                      style={{ width: "80px", textAlign: "right", padding: "2px 4px", fontSize: "12px" }} 
                                      onChange={(e) => handleSubFeeChange(idx, e.target.value)} 
                                      onBlur={() => handleSubFeeBlur(idx)} 
                                    />
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}
                        </td>
                        <td>
                          <button type="button" className={`misu-toggle ${s.available ? "on" : ""}`} onClick={() => setServices(old => old.map((x, j) => i === j ? { ...x, available: !x.available } : x))}>
                            {s.available ? "On" : "Off"}
                          </button>
                        </td>
                        <td>
                          <div style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
                            <span style={{ fontWeight: "bold", color: "#14213d", fontSize: "14px" }}>₱</span>
                            <input className="misu-inline" type="text" placeholder="0.00" value={s.fee} style={{ width: "90px", textAlign: "right" }} onChange={(e) => handleFeeChange(i, e.target.value)} onBlur={() => handleFeeBlur(i)} />
                          </div>
                          {isTorRow && <small style={{ display: "block", color: "#64748b", marginTop: "4px", fontSize: "11px" }}>(Document Stamp Tax)</small>}
                        </td>
                        <td><input className="misu-inline" value={s.requirements || ""} onChange={e => setServices(old => old.map((x, j) => i === j ? { ...x, requirements: e.target.value } : x))} /></td>
                        <td><input className="misu-inline" value={s.duration || ""} onChange={e => setServices(old => old.map((x, j) => i === j ? { ...x, duration: e.target.value } : x))} /></td>
                      </tr>
                    );
                  })}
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
              <button type="button" className="misu-btn" onClick={() => { setSection("Records"); setRecordQuery(""); setExpandedStudent(""); }}>
                Open student records
              </button>
            </section>

            <div className="misu-toolbar bau-report-filter-bar" style={{ marginBottom: "20px", background: "#e8ecf5", padding: "12px", borderRadius: "8px", display: "flex", alignItems: "center", gap: "10px" }}>
              <span style={{ fontSize: "14px", fontWeight: "700", color: "#102b57" }}>Report Timeframe Filter:</span>
              <div className="bau-timeframe-options" style={{ display: "flex", gap: "6px" }}>
                {["Daily", "Weekly", "Monthly", "Yearly"].map((mode) => (
                  <button key={mode} type="button" className={`misu-btn small ${timeframe === mode ? "" : "outline"}`} style={timeframe === mode ? { background: "#2442c5", color: "#fff" } : { background: "#fff" }} onClick={() => setTimeframe(mode)}>{mode}</button>
                ))}
              </div>
              <span style={{ marginLeft: "auto", fontSize: "12px", color: "#52617a" }}>Active Range: <strong>{timeframe} Data Metrics</strong></span>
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
                <h2>Most requested documents</h2>
                {services.map(s => {
                  const matchingVisitsCount = reportRows.filter(r => {
                    const isValidTransaction = ["Claimed", "Served", "Done", "claimed"].includes(r.status);
                    if (!isValidTransaction) return false;
                    const rawTargetName = String(r.service || r.product || "").toLowerCase().trim();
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
                <button type="button" className="misu-btn" onClick={exportCSV} style={{ marginTop: "15px" }}>Export CSV Report</button>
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
        <div className="misu-overlay">
          <section className="misu-modal" role="dialog" aria-modal="true">
            <button type="button" className="misu-close" onClick={() => setModal(null)}>×</button>
            <h2>Add walk-in transaction</h2>
            <p className="muted">No online request ticket is created. The transaction is logged inside the queue sequence matrix natively.</p>
            <form className="misu-form" onSubmit={addWalkin}>
              <label>
                Student number
                <input 
                  required 
                  value={walkIn.number} 
                  placeholder="e.g. 2024-100400"
                  onChange={e => setWalkIn({ ...walkIn, number: e.target.value })} 
                  onBlur={async () => {
                    if (!walkIn.number.trim()) return;
                    try {
                      const res = await fetch(`http://localhost:5000/api/superadmin/validate-student/${walkIn.number.trim()}`);
                      const data = await res.json();
                      if (data.valid) {
                        setWalkIn(prev => ({ ...prev, student: data.name }));
                        setNotice(`Verified student profile match: ${data.name}`);
                      } else {
                        setNotice("Warning: Student ID not found in database registry.");
                      }
                    } catch (err) { console.error(err); }
                  }}
                />
              </label>
              <label>Student name<input required value={walkIn.student} onChange={e => setWalkIn({ ...walkIn, student: e.target.value })} /></label>
              <label>Program Block<select value={walkIn.program} onChange={e => setWalkIn({ ...walkIn, program: e.target.value })}>{["BSIT", "BSCS", "BSBA", "BSED", "BEED", "Other"].map(p => <option key={p}>{p}</option>)}</select></label>
              <label>Document Service<select value={walkIn.service} onChange={e => setWalkIn({ ...walkIn, service: e.target.value })}>{services.filter(s => s.available).map(s => <option key={s.name}>{s.name}</option>)}</select></label>
              <button className="misu-btn" type="submit">Save walk-in</button>
            </form>
          </section>
        </div>
      )}

      {modal?.type === "verify" && (
        <VerifyAtCounterModal 
          item={modal.row} 
          fields={[{ label: "Name", value: modal.row.student }, { label: "Student number", value: modal.row.number }, { label: "Document", value: modal.row.service }]} 
          officeLabel="SRAU · Student Records and Admission" 
          onClose={() => setModal(null)} 
          onComplete={status => updateStatus(modal.row.id, status === "Served" ? "Claimed" : "No-show")} 
        />
      )}
    </div>
  );
}
