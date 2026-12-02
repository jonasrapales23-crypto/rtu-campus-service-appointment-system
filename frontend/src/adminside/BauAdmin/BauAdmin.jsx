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

const navSections = ["Dashboard", "Appointments", "Slots", "Products", "Reports"];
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

  function refreshData() {
    fetchAdminAppointments("BAU").then((liveData) => {
      if (liveData && Array.isArray(liveData)) {
        setRows([...liveData]);
      }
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
            const parsedFee = parseFloat(cleanNumericFee);
            const standardizedFee = !isNaN(parsedFee) ? parsedFee.toFixed(2) : "0.00";

            return { ...p, id: resolvedId, fee: standardizedFee };
          })
        );
      }
    }).catch((err) => console.error("Database tracking lookup failure:", err));
  }

  useEffect(() => {
    refreshData();
  }, [selectedDate]);
  const { slots, setSlots, dayStatus } = useDailySlots({ template: initialSlots, rows, selectedDate });
  const today = rows.filter(r => r.date === selectedDate);
  const weekStart = new Date(`${selectedDate}T00:00:00`); 
  weekStart.setDate(weekStart.getDate() - 6);
  const weekRows = rows.filter(r => r.date >= weekStart.toISOString().slice(0, 10) && r.date <= selectedDate);
  const filtered = useMemo(() => rows.filter(r => `${r.id} ${r.student} ${r.number} ${r.product || r.service}`.toLowerCase().includes(query.toLowerCase())), [rows, query]);
  
  // Safe Analytics Distribution Calculations
  const hours = Array.of(8, 9, 10, 11, 13, 14, 15, 16).map(hour => ({ 
    hour, 
    count: weekRows.filter(r => { 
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

  function handleFeeChange(index, value) {
    let cleanVal = value.replace(/[^0-9.]/g, "");
    const parts = cleanVal.split(".");
    if (parts.length > 2) cleanVal = `${parts[0]}.${parts[1]}`;
    setProducts((old) => old.map((p, i) => (i === index ? { ...p, fee: cleanVal } : p)));
  }

  function handleFeeBlur(index) {
    setProducts((old) =>
      old.map((p, i) => i === index ? { ...p, fee: !isNaN(parseFloat(p.fee)) ? parseFloat(p.fee).toFixed(2) : "0.00" } : p)
    );
  }

  async function handleSaveAllFees() {
    setIsSaving(true); setNotice("");
    try {
      for (let i = 0; i < products.length; i++) {
        const item = products[i];
        const targetId = item.id || (i + 10);
        await updateServiceFee(targetId, item.fee, "BAU Admin");
      }
      setNotice("Service configurations synchronized successfully.");
      refreshData();
    } catch (err) { setNotice("Data sync failure: " + err.message); }
    finally { setIsSaving(false); }
  }

  async function updateStatus(targetId, targetStatus) {
    if (!targetId) return;
    try {
      await updateAdminStatus(targetId, targetStatus, "BAU Admin");
      setNotice("Appointment record updated successfully inside the database layers.");
      setModal(null);
      refreshData();
    } catch (err) { console.error(err); setNotice("Failed to update status parameters."); }
  }

  function openStudent(r) {
    setRecordQuery(r.number && r.number !== "Not provided" ? r.number : r.student);
    setExpandedStudent(r.number && r.number !== "Not provided" ? r.number : r.student);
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
        officeCode: "BAU",
        service: walkIn.product,
        date: selectedDate,
        time: "Walk-in",
        student: { name: walkIn.student.trim(), program: walkIn.program },
        studentName: walkIn.student.trim(),
        studentProgram: walkIn.number.trim(),
        feeText: "0.00",
      });
      setWalkIn({ student: "", number: "", program: "BSIT", product: products[0]?.name || "Books" });
      setModal(null);
      setSection("Appointments");
      setNotice("Walk-in saved to database.");
      refreshData();
    } catch (err) { setNotice("Failed to save walk-in: " + err.message); }
  }

  function exportCSV() {
    const csv = ["Control number,Student,Student number,Program,Service,Date,Time,Type,Status", ...rows.map(r => [r.id, r.student, r.number, r.program, r.product || r.service, r.date, r.time, r.type, r.status].map(v => `"${String(v).replaceAll('"', '""')}"`).join(","))].join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8;" }));
    const a = document.createElement("a");
    a.href = url; a.download = "bau-report.csv"; a.click(); URL.revokeObjectURL(url);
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
                <td>{r.product || r.service}</td>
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
                        <button type="button" className="misu-btn small outline" onClick={() => updateStatus(r.id, "no-show")}>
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
      <Navbar accountType="bau-admin" adminSection={section === "Records" ? "Reports" : section} onAdminNavigate={item => { setSection(item); setNotice(""); setQuery(""); }} />
      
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
                    <thead><tr><th>Time</th><th>Booked</th><th>Capacity</th></tr></thead>
                    <tbody>
                      {slots.slice(0, 5).map(s => (
                        <tr key={s.time}>
                          <td>{s.time}</td>
                          <td>{s.booked}</td>
                          <td>{s.closed ? "Closed" : s.capacity}</td>
                        </tr>
                      ))}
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
                        <td>{(s.name === "Books" || s.name === "Uniforms") ? <button className="misu-btn small" type="button" onClick={async () => { const id = s.name === "Books" ? 10 : 11; if (modal?.type === `show-${s.name.toLowerCase()}`) setModal(null); else { const list = await fetchSubServices(id); setModal({ type: `show-${s.name.toLowerCase()}`, serviceId: id, items: list }); } }}>{modal?.type === `show-${s.name.toLowerCase()}` ? "Hide" : "Expand ↓"}</button> : <span className="muted">—</span>}</td>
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
                <div className="misu-table-wrap" style={{ maxHeight: "350px", overflowY: "auto" }}>
                  <table className="misu-table">
                    <thead><tr><th>Variant Details</th><th>Status</th><th>Price</th></tr></thead>
                    <tbody>
                      {modal.items.map((subItem, subIdx) => (
                        <tr key={subItem.id}>
                          <td><b>{subItem.name}</b></td>
                          <td><button type="button" className={`misu-toggle ${subItem.available ? "on" : ""}`} onClick={() => { const updated = modal.items.map((b, bIdx) => subIdx === bIdx ? { ...b, available: !b.available } : b); setModal({ ...modal, items: updated }); }}>{subItem.available ? "Available" : "Disabled"}</button></td>
                          <td>₱<input className="misu-inline" type="text" value={subItem.fee} style={{ width: "80px", textAlign: "right" }} onChange={(e) => { const updated = modal.items.map((b, bIdx) => subIdx === bIdx ? { ...b, fee: e.target.value.replace(/[^0-9.]/g, "") } : b); setModal({ ...modal, items: updated }); }} /></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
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
            
            <div className="misu-stats">
              <div><strong>{weekRows.length}</strong><span>Appointments this week</span></div>
              <div className="green"><strong>{weekRows.filter(r => ["Claimed", "Served", "Done"].includes(r.status)).length}</strong><span>Completed</span></div>
              <div className="red"><strong>{weekRows.filter(r => r.status === "No-show").length}</strong><span>No-shows</span></div>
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
                  const matchingVisitsCount = weekRows.filter(r => {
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
                <button type="button" className="misu-btn" onClick={exportCSV}>Export CSV</button>
              </section>
            </div>
            
            <section className="misu-panel">
              <h2>All Appointments Master History Archive</h2>
              <div className="misu-toolbar"><input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search report by student or control number" /></div>
              {table(filtered, false)}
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
              <label>Student number<input required value={walkIn.number} onChange={e => setWalkIn({ ...walkIn, number: e.target.value })} /></label>
              <label>Program<select value={walkIn.program} onChange={e => setWalkIn({ ...walkIn, program: e.target.value })}><option>BSIT</option><option>BSCS</option><option>BSBA</option></select></label>
              <label>Service<select value={walkIn.product} onChange={e => setWalkIn({ ...walkIn, product: e.target.value })}>{products.filter(s => s.available).map(s => <option key={s.name}>{s.name}</option>)}</select></label>
              <button className="misu-btn">Save walk-in</button>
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
          onComplete={status => updateStatus(modal.row.id, status === "Served" ? "claimed" : "no-show")} 
        />
      )}
    </div>
  );
}
