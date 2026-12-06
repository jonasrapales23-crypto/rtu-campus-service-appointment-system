import { useEffect, useMemo, useState } from "react";
import { 
  createAppointment, 
  fetchAdminAppointments, 
  updateAdminStatus, 
  fetchOfficeServices, 
  updateServiceFee, 
  fetchSubServices, 
  updateBatchSubServices 
} from "../../services/appointments.js";
import Navbar from "../../navbar/Navbar.jsx";
import CalendarSlotManagement from "../CalendarSlotManagement/CalendarSlotManagement.jsx";
import VerifyAtCounterModal from "../components/VerifyAtCounterModal.jsx";
import useDailySlots from "../CalendarSlotManagement/useDailySlots.js";
import "../MisuAdmin/MisuAdmin.css";
import "./BauAdmin.css";

const seedServices = [
  { id: 10, name: "Books", available: true, eligibility: "All students", capacity: 350, fee: "0.00" },
  { id: 11, name: "Uniforms", available: true, eligibility: "All students", capacity: 250, fee: "0.00" },
  { id: 12, name: "Sablay", available: true, eligibility: "Graduating students only", capacity: 200, fee: "0.00" },
  { id: 13, name: "Graduation pictorial", available: true, eligibility: "Graduating students only", capacity: 200, fee: "0.00" },
  { id: 14, name: "Concessionaires", available: true, eligibility: "Set by office", capacity: 0, fee: "0.00" }
];

const closedStatuses = ["Cancelled", "Claimed", "No-show", "Served"];
const badgeClass = (s) => String(s || "").toLowerCase().replaceAll(" ", "-");

const initialSlots = [
  { time: "8:00 AM", capacity: 12, booked: 0, closed: false },
  { time: "8:30 AM", capacity: 12, booked: 0, closed: false },
  { time: "9:00 AM", capacity: 12, booked: 0, closed: false },
  { time: "10:00 AM", capacity: 12, booked: 0, closed: false },
  { time: "1:00 PM", capacity: 12, booked: 0, closed: false },
  { time: "1:30 PM", capacity: 0, booked: 0, closed: true }
];

export default function BauAdmin() {
  const [section, setSection] = useState("Dashboard");
  const [rows, setRows] = useState([]);
  const [products, setProducts] = useState(seedServices);
  const [selectedDate, setSelectedDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [isSaving, setIsSaving] = useState(false);
  const [query, setQuery] = useState("");
  const [recordQuery, setRecordQuery] = useState("");
  const [expandedStudent, setExpandedStudent] = useState("");
  const [queueFilters, setQueueFilters] = useState({ product: "All products", status: "All statuses", type: "All types" });
  const [notice, setNotice] = useState("");
  const [walkIn, setWalkIn] = useState({ student: "", number: "", program: "BSIT", product: seedServices[0].name });
  const [modal, setModal] = useState(null);
  const [updatingAppointmentId, setUpdatingAppointmentId] = useState(null);
  const [timeframe, setTimeframe] = useState("Weekly");
  const { slots, setSlots, dayStatus } = useDailySlots({ rows, selectedDate, officeName: "BAU" });
  const today = rows.filter(r => r.date === selectedDate);
  const filtered = useMemo(() => rows.filter(r => `${r.id} ${r.student} ${r.number} ${r.product || r.service}`.toLowerCase().includes(query.toLowerCase())), [rows, query]);

  // Dynamic Presentation Demo Filter Range Assignment Engine
  const reportRows = useMemo(() => {
    const anchorDate = new Date(`${selectedDate}T00:00:00`);
    return rows.filter((r) => {
      const rowDate = new Date(`${r.date}T00:00:00`);
      if (timeframe === "Daily") {
        return r.date === selectedDate;
      }
      if (timeframe === "Weekly") {
        const start = new Date(anchorDate);
        start.setDate(start.getDate() - 6);
        return rowDate >= start && rowDate <= anchorDate;
      }
      if (timeframe === "Monthly") {
        return rowDate.getMonth() === anchorDate.getMonth() && rowDate.getFullYear() === anchorDate.getFullYear();
      }
      if (timeframe === "Yearly") {
        return rowDate.getFullYear() === anchorDate.getFullYear();
      }
      return true;
    });
  }, [rows, selectedDate, timeframe]);

  // Dynamic Busiest Hours Frequency Tracker Layer
  const hours = Array.of(8, 9, 10, 11, 13, 14, 15, 16, 17).map(hour => ({ 
    hour, 
    count: reportRows.filter(r => { 
      const timeStr = String(r.time || r.time_slot || "");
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

  function refreshData() {
    fetchAdminAppointments("BAU").then((liveData) => {
      if (liveData && Array.isArray(liveData)) setRows([...liveData]);
    }).catch(() => setRows([]));

    fetchOfficeServices("BAU").then((dbServices) => {
      if (dbServices && Array.isArray(dbServices) && dbServices.length > 0) {
        setProducts((oldProducts) =>
          oldProducts.map((p, index) => {
            const dbMatch = dbServices.find(
              (x) => String(x.service_name || "").toLowerCase().trim() === String(p.name || "").toLowerCase().trim()
            );
            const fallbackDbRow = dbServices[index] || {};
            const resolvedId = dbMatch ? dbMatch.id : (fallbackDbRow.id || (index + 10));
            const liveFee = dbMatch ? (dbMatch.fee_text ?? dbMatch.fee) : (fallbackDbRow.fee_text ?? fallbackDbRow.fee ?? p.fee);
            const cleanNumericFee = String(liveFee).replace(/[^0-9.]/g, "");
            const standardizedFee = !isNaN(parseFloat(cleanNumericFee)) ? parseFloat(cleanNumericFee).toFixed(2) : "0.00";
            return { ...p, id: resolvedId, fee: standardizedFee };
          })
        );
      }
    }).catch((err) => console.error("Database tracking lookup failure:", err));
  }

  useEffect(() => { refreshData(); }, [selectedDate]);

  function handleFeeChange(index, value) {
    let cleanVal = value.replace(/[^0-9.]/g, "");
    const parts = cleanVal.split(".");
    if (parts.length > 2) cleanVal = `${parts[0]}.${parts[1]}`;
    setProducts((old) => old.map((p, i) => (i === index ? { ...p, fee: cleanVal } : p)));
  }

  function handleFeeBlur(index) {
    setProducts((old) => old.map((p, i) => i === index ? { ...p, fee: !isNaN(parseFloat(p.fee)) ? parseFloat(p.fee).toFixed(2) : "0.00" } : p));
  }

  async function handleSaveAllFees() {
    setIsSaving(true); setNotice("");
    try {
      for (let i = 0; i < products.length; i++) {
        const item = products[i];
        await updateServiceFee(item.id || (i + 10), item.fee, "BAU Admin");
      }
      setNotice("Service configurations synchronized successfully."); refreshData();
    } catch (err) { setNotice("Data sync failure: " + err.message); }
    finally { setIsSaving(false); }
  }

  async function updateStatus(targetId, targetStatus) {
    if (targetId === null || targetId === undefined || String(targetId).trim() === "") {
      setNotice("Unable to update this appointment: its database ID is missing.");
      return;
    }
    if (updatingAppointmentId !== null) return;

    setUpdatingAppointmentId(String(targetId));
    setNotice("");
    try {
      const result = await updateAdminStatus(targetId, targetStatus, "BAU Admin");
      if (!result?.success) {
        throw new Error(result?.error || "The server did not confirm the appointment update.");
      }

      // Remove the completed/no-show appointment from the active queue immediately.
      const nextStatus = targetStatus === "No-show" ? "No-show" : "Claimed";
      setRows((currentRows) => currentRows.map((row) =>
        String(row.dbId) === String(targetId) ? { ...row, status: nextStatus } : row
      ));
      setModal(null);
      setNotice(targetStatus === "No-show"
        ? "Appointment marked as No-show."
        : "Appointment marked as served.");

      // Reconcile the local queue with the database after the successful update.
      const refreshedRows = await fetchAdminAppointments("BAU");
      if (Array.isArray(refreshedRows)) setRows(refreshedRows);
    } catch (err) {
      console.error("BAU appointment status update failed:", err);
      setNotice(`Could not update appointment: ${err.message || "Please try again."}`);
    } finally {
      setUpdatingAppointmentId(null);
    }
  }

  function openStudent(r) {
    setRecordQuery(r.number && r.number !== "Not provided" ? r.number : r.student);
    setExpandedStudent(r.number && r.number !== "Not provided" ? r.number : r.student);
    setSection("Records"); setQuery("");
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

      setNotice("Committing transaction to active appointment rows...");
      
      const activeSystemDateObj = new Date();
      let hourVal = activeSystemDateObj.getHours();
      const minuteVal = String(activeSystemDateObj.getMinutes()).padStart(2, "0");
      const ampmMarker = hourVal >= 12 ? "PM" : "AM";
      hourVal = hourVal % 12;
      hourVal = hourVal ? hourVal : 12;
      const computedSlotTimeString = `${String(hourVal).padStart(2, "0")}:${minuteVal} ${ampmMarker}`;

      await createAppointment({
        officeCode: "BAU",
        service: walkIn.product,
        date: selectedDate,
        // FIXED: Replaced static text with the computed operational timestamp signature string
        time: computedSlotTimeString,
        student_id_number: cleanStudentNumber,
        studentNumber: cleanStudentNumber,
        name: verifyData.name,
        profileName: verifyData.name,
        studentName: verifyData.name,
        student: { 
          name: verifyData.name, 
          program: walkIn.program,
          number: cleanStudentNumber 
        },
        feeText: "0.00",
        type: "Walk-in"
      });

      // Reset application tracking hooks cleanly
      setWalkIn({ student: "", number: "", program: "BSIT", product: products[0]?.name || "Books" });
      setModal(null);
      setSection("Appointments");
      setNotice(`Walk-in confirmed successfully for ${verifyData.name}.`);
      refreshData();
    } catch (err) { 
      setNotice("Transaction processing error: " + err.message); 
    }
  }



  function exportCSV() {
    const csv = ["Control number,Student,Student number,Program,Service,Date,Time,Type,Status", ...reportRows.map(r => [r.id, r.student, r.number, r.program, r.product || r.service, r.date, r.time, r.type, r.status].map(v => `"${String(v).replaceAll('"', '""')}"`).join(","))].join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8;" }));
    const a = document.createElement("a");
    a.href = url; a.download = `bau-${timeframe.toLowerCase()}-report.csv`; a.click(); URL.revokeObjectURL(url);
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
<th>Item Details</th>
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
      <td>{r.product || r.service}</td>
      <td></td>
      <td>{r.date}<small>{r.time}</small></td>
      <td>{r.type}</td>

      <td><span className={`misu-badge ${badgeClass(r.status)}`}>{r.status}</span></td>
                {actions && (
                  <td>
                    <div className="misu-row-actions">
                      {!closedStatuses.includes(r.status) && (
                        <button type="button" className="misu-btn small" disabled={updatingAppointmentId !== null} onClick={() => setModal({ type: "verify", row: r })}>
                          Verify / mark served
                        </button>
                      )}
                      {!closedStatuses.includes(r.status) && (
                        <button type="button" className="misu-btn small outline" disabled={updatingAppointmentId !== null} onClick={() => updateStatus(r.dbId, "No-show")}>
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
    <div className="misu-shell rtu-shell bau-shell">
<Navbar 
  accountType="bau-admin" 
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
            <p className="misu-eyebrow">BUSINESS AFFAIRS UNIT</p>
            <h1>BAU · {section === "Appointments" ? "Active Appointments" : section}</h1>
            <p className="muted">Manage BAU bookings, product requests, pickups, and daily capacity.</p>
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
                                <span className="misu-badge bau-neutral-badge">Closed</span>
                              ) : dynamicLeftBalance === 0 ? (
                                <span className="misu-badge bau-neutral-badge">Full</span>
                              ) : (
                                <span className="misu-badge bau-neutral-badge">{dynamicLeftBalance} left</span>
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
              <select value={queueFilters.product} onChange={e => setQueueFilters({ ...queueFilters, product: e.target.value })}><option>All products</option>{products.map(s => <option key={s.name}>{s.name}</option>)}</select>
            </div>
            <p className="muted">Finalized appointments automatically move straight into the Reports archive list.</p>
            {table(filtered.filter(r => !closedStatuses.includes(r.status) && (queueFilters.product === "All products" || String(r.product || r.service).toLowerCase().trim() === queueFilters.product.toLowerCase().trim())), true)}
          </>
        )}

        {section === "Records" && (
          <>
            <section className="misu-panel bau-records-back"><button type="button" className="misu-btn outline" onClick={() => setSection("Reports")}>← Back to reports</button></section>
            <div className="misu-toolbar"><input value={recordQuery} onChange={e => { setRecordQuery(e.target.value); setExpandedStudent(""); }} placeholder="Search student name or student number" /></div>
            {[...new Map(rows.filter(r => `${r.student} ${r.number}`.toLowerCase().includes(recordQuery.toLowerCase())).map(r => [`${r.number}-${r.student}`, r])).values()].map(r => {
              const key = r.number || r.student;
              return <section className="misu-panel misu-record" key={`${r.number}-${r.student}`}><button type="button" className="misu-record-title" onClick={() => setExpandedStudent(expandedStudent === key ? "" : key)}><span><h2>{r.student}</h2><p>{r.number} · {r.program}</p></span></button>{(expandedStudent === key || recordQuery.trim()) && <div className="misu-table-wrap"><table className="misu-table"><thead><tr><th>Date</th><th>Service</th><th>Control no.</th><th>Status</th></tr></thead><tbody>{rows.filter(x => x.number === r.number).map(x => <tr key={x.id}><td>{x.date}</td><td>{x.product || x.service}</td><td>{x.id}</td><td><span className={`misu-badge ${badgeClass(x.status)}`}>{x.status}</span></td></tr>)}</tbody></table></div>}</section>;
            })}
          </>
        )}

        {section === "Slots" && <CalendarSlotManagement officeName="BAU" slots={slots} setSlots={setSlots} selectedDate={selectedDate} setSelectedDate={setSelectedDate} getDayStatus={dayStatus} onNotice={setNotice} />}

        {section === "Products" && (
          <>
            <section className="misu-panel">
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "20px" }}>
                <h2 style={{ margin: 0 }}>Services and General Category Fees</h2>
                <button className="misu-btn" type="button" disabled={isSaving} onClick={handleSaveAllFees} style={{ background: "#2442c5" }}>{isSaving ? "Synchronizing..." : "Save Base Fees"}</button>
              </div>
              <div className="misu-table-wrap">
                <table className="misu-table">
                  <thead><tr><th>Service Category</th><th>Status</th><th>Base Fee</th><th>Catalog</th></tr></thead>
                  <tbody>
                    {products.map((s, i) => (
                      <tr key={s.name}>
                        <td><b>{s.name}</b></td>
                        <td><button type="button" className={`misu-toggle ${s.available ? "on" : ""}`} onClick={() => setProducts(old => old.map((x, j) => i === j ? { ...x, available: !x.available } : x))}>{s.available ? "Active" : "Off"}</button></td>
                        <td>₱<input className="misu-inline" type="text" value={s.fee} style={{ width: "80px", textAlign: "right" }} onChange={(e) => handleFeeChange(i, e.target.value)} onBlur={() => handleFeeBlur(i)} /></td>
                       <td>
  {(s.name === "Books" || s.name === "Uniforms") ? (
    <button 
      className="misu-btn small" 
      type="button" 
      onClick={async () => { 
        const id = s.name === "Books" ? 10 : 11; 
        if (modal?.type === `show-${s.name.toLowerCase()}`) {
          setModal(null); 
        } else { 
          const list = await fetchSubServices(id); 
          const unifiedList = Array.isArray(list) ? list.map(item => ({
            id: item.id,
            service_id: item.service_id || id,
            name: item.sub_service_name || item.name || "",
            sub_service_name: item.sub_service_name || item.name || "",
            fee: !isNaN(parseFloat(item.fee_amount ?? item.fee)) ? parseFloat(item.fee_amount ?? item.fee).toFixed(2) : "0.00",
            available: item.available ?? (item.is_available === 1 || item.is_available === true)
          })) : [];
          setModal({ type: `show-${s.name.toLowerCase()}`, serviceId: id, items: unifiedList }); 
        } 
      }}
    >
      {modal?.type === `show-${s.name.toLowerCase()}` ? "Hide" : "Expand ↓"}
    </button>
  ) : (
    <span className="muted">—</span>
  )}
</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
                        {modal && (modal.type === "show-books" || modal.type === "show-uniforms") && (
              <section className="misu-panel" style={{ marginTop: "20px", borderLeft: "4px solid #2442c5", paddingLeft: "20px" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "15px" }}>
                  <h3>Specific Sub-Items Configuration Matrix</h3>
                  <button className="misu-btn" type="button" style={{ background: "#10b981" }} onClick={async () => { setIsSaving(true); await updateBatchSubServices(modal.items, "BAU Head Staff"); setNotice("Inventory Options Updated."); setIsSaving(false); setModal(null); }}>Save Sub-Item Changes</button>
                </div>
                <div className="misu-table-wrap" style={{ maxHeight: "350px", overflowY: "auto", marginBottom: "15px" }}>
                  <table className="misu-table">
                    <thead><tr><th>Variant Details</th><th>Status</th><th>Price</th></tr></thead>
                                          <tbody>
                      {modal.items.map((subItem, subIdx) => (
                        <tr key={`bau-sub-row-${subItem.id || 'new'}-${subIdx}-${subItem.name || subItem.sub_service_name}`}>
                          <td><b>{subItem.name || subItem.sub_service_name}</b></td>
                          <td>
                            <button type="button" className={`misu-toggle ${subItem.available ? "on" : ""}`} onClick={() => { const updated = modal.items.map((b, bIdx) => subIdx === bIdx ? { ...b, available: !b.available } : b); setModal({ ...modal, items: updated }); }}>
                              {subItem.available ? "Available" : "Disabled"}
                            </button>
                          </td>
                          <td>
                            ₱<input 
  className="misu-inline" 
  type="text" 
  value={subItem.fee} 
  style={{ width: "80px", textAlign: "right" }} 
  onChange={(e) => { 
    let cleanVal = e.target.value.replace(/[^0-9.]/g, "");
    const parts = cleanVal.split(".");
    if (parts.length > 2) cleanVal = `${parts[0]}.${parts[1]}`;
    const updated = modal.items.map((b, bIdx) => subIdx === bIdx ? { ...b, fee: cleanVal } : b); 
    setModal({ ...modal, items: updated }); 
  }}
  onBlur={() => {
    const parsed = parseFloat(subItem.fee);
    const updated = modal.items.map((b, bIdx) => subIdx === bIdx ? { ...b, fee: !isNaN(parsed) ? parsed.toFixed(2) : "0.00" } : b);
    setModal({ ...modal, items: updated });
  }}
/>

                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="bau-add-item-form" style={{ display: "flex", gap: "10px", alignItems: "center", background: "#f8fafc", padding: "12px", borderRadius: "6px", border: "1px solid #e2e8f0" }}>
                  <input type="text" id="newSubItemName" placeholder="Enter new item details (e.g., 6617 — Treasury Management)" style={{ flex: 1, padding: "6px 12px", border: "1px solid #cbd5e1", borderRadius: "4px" }} />
                  <input 
  type="text" 
  id="newSubItemFee" 
  placeholder="0.00" 
  style={{ width: "80px", padding: "6px 12px", border: "1px solid #cbd5e1", borderRadius: "4px", textAlign: "right" }}
  onChange={(e) => {
    let cleanVal = e.target.value.replace(/[^0-9.]/g, "");
    const parts = cleanVal.split(".");
    if (parts.length > 2) cleanVal = `${parts[0]}.${parts[1]}`;
    e.target.value = cleanVal;
  }}
/>

                  <button 
                    type="button" 
                    className="misu-btn" 
                    style={{ padding: "6px 16px", background: "#2442c5", whiteSpace: "nowrap" }}
                    onClick={() => {
                      const nameEl = document.getElementById("newSubItemName");
                      const feeEl = document.getElementById("newSubItemFee");
                      if (!nameEl?.value.trim()) return;
                      
                      const parsedFee = parseFloat(feeEl?.value);
                      const standardizedFee = !isNaN(parsedFee) ? parsedFee.toFixed(2) : "0.00";
                      
                      const newItem = {
                        id: null,
                        service_id: modal.serviceId,
                        name: nameEl.value.trim(),
                        sub_service_name: nameEl.value.trim(),
                        fee: standardizedFee,
                        available: true
                      };
                      
                      setModal({ ...modal, items: [...modal.items, newItem] });
                      nameEl.value = "";
                      if (feeEl) feeEl.value = "";
                    }}
                  >
                    + Add to List
                  </button>
                </div>

              </section>
            )}
          </>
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
              <span style={{ fontSize: "14px", fontWeight: "700", color: "#102b57" }}>Report Timeframe:</span>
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
                Filtered Range: <strong>{timeframe} Data Metrics</strong>
              </span>
            </div>

            <div className="misu-stats">
              <div><strong>{reportRows.length}</strong><span>Appointments ({timeframe})</span></div>
              <div className="green"><strong>{reportRows.filter(r => ["Claimed", "Served", "Done", "claimed"].includes(r.status)).length}</strong><span>Completed</span></div>
              <div className="red"><strong>{reportRows.filter(r => r.status === "No-show" || r.status === "No-show").length}</strong><span>No-shows</span></div>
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
                <h2>Most booked products</h2>
                {products.map(s => {
                  const matchingVisitsCount = reportRows.filter(r => {
                    const rawTargetName = String(r.product || r.service || r.sub_service_text || "").toLowerCase().trim();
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
              {table(reportRows.filter(r => `${r.id} ${r.student} ${r.number} ${r.product || r.service}`.toLowerCase().includes(query.toLowerCase())), false)}
            </section>
          </>
        )}
      </main>

      {modal && modal.type === "walkin" && (
        <div className="misu-overlay">
          <section className="misu-modal" role="dialog" aria-modal="true">
            <button type="button" className="misu-close" onClick={() => setModal(null)}>×</button>
            <h2>Add counter walk-in student</h2>
            <form className="misu-form" onSubmit={addWalkin}>
              <label>Student name<input required value={walkIn.student} onChange={e => setWalkIn({ ...walkIn, student: e.target.value })} /></label>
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
          // Dynamically binds name inside row view matching database records
          setWalkIn(prev => ({ ...prev, student: data.name }));
          setNotice(`Verified student profile match: ${data.name}`);
        } else {
          setNotice("Warning: Student ID not found in database registry.");
        }
      } catch (err) { console.error(err); }
    }}
  />
</label>

              <label>Program<select value={walkIn.program} onChange={e => setWalkIn({ ...walkIn, program: e.target.value })}><option>BSIT</option><option>BSCS</option><option>BSBA</option></select></label>
              <label>Service<select value={walkIn.product} onChange={e => setWalkIn({ ...walkIn, product: e.target.value })}>{products.filter(s => s.available).map(s => <option key={s.name}>{s.name}</option>)}</select></label>
              <button className="misu-btn" type="submit">Save walk-in</button>
            </form>
          </section>
        </div>
      )}

      {modal?.type === "verify" && (
        <VerifyAtCounterModal 
          item={modal.row} 
          fields={[{ label: "Name", value: modal.row.student }, { label: "Student no.", value: modal.row.number }]} 
          officeLabel="BAU · Business Affairs" 
          onClose={() => setModal(null)} 
          onComplete={status => updateStatus(modal.row.dbId, status === "Served" ? "Claimed" : "No-show")} 
        />
      )}
    </div>
  );
}
