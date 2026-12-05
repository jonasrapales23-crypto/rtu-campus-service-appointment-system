import { useEffect, useMemo, useState } from "react";
import { fetchAdminAppointments, fetchAuditLogs } from "../../services/appointments.js";
import Navbar from "../../navbar/Navbar.jsx";
import "./SuperAdmin.css";

const initialOffices = [
  { name: "HSU", booked: 0, done: 0, noShow: 0, status: "Open", booking: "2 days ahead", capacity: "100 / day", noShowRule: "Rebook", walkIns: "Yes", managedBy: "Staff" },
  { name: "SRAU", booked: 0, done: 0, noShow: 0, status: "Open", booking: "5 working days ahead", capacity: "75–100 / day", noShowRule: "Rebook", walkIns: "Yes", managedBy: "Head or staff" },
  { name: "MISU", booked: 0, done: 0, noShow: 0, status: "Open", booking: "As students arrive", capacity: "60+ / day", noShowRule: "Remove from log", walkIns: "Yes", managedBy: "Staff at window" },
  { name: "BAU", booked: 0, done: 0, noShow: 0, status: "Closed", booking: "1 day ahead", capacity: "Books 350; uniforms 250; Sablay 200; grad pictorial 200", noShowRule: "Rebook", walkIns: "Yes", managedBy: "Head or staff" },
];

export default function SuperAdmin() {
  const [section, setSection] = useState("Overview");
  const [offices, setOffices] = useState(initialOffices);
  const [accounts, setAccounts] = useState([]);
  const [services, setServices] = useState([]);
  const [audit, setAudit] = useState([]);
  const [accountSearch, setAccountSearch] = useState("");
  const [auditSearch, setAuditSearch] = useState("");
  const [officeFilter, setOfficeFilter] = useState("All offices");
  const [accountModal, setAccountModal] = useState(null);
  const [notice, setNotice] = useState("");
  const [forecastOffice, setForecastOffice] = useState("SRAU");
  const [showPassword, setShowPassword] = useState(false);
  const [busiestHours, setBusiestHours] = useState([]);
  const [requestedServices, setRequestedServices] = useState([]);
  const [activityFrom, setActivityFrom] = useState("");
  const [activityTo, setActivityTo] = useState("");

     async function loadCampusProfiles() {
    try {
      const res = await fetch("http://localhost:5000/api/superadmin/users");
      const data = await res.json();
      if (Array.isArray(data)) {
        const unifiedAccounts = data.map(u => {
          const rawRole = String(u.role || "student").toLowerCase().trim();
          const rawId = String(u.student_id_number || "").toLowerCase().trim();
          
          if (rawRole === "super-admin" || rawId.includes("super")) {
            return { id: u.id, name: u.name, email: u.email, role: "Super Admin", office: "SYSTEM", active: true, number: u.student_id_number };
          }
          
          // FIXED: Maps normalized workspace strings from custom identifiers to bypass column ENUM limits
          let officePrefix = "None";
          let displayRole = "Student";
          
          if (rawRole === "admin" || rawRole === "staff") {
            if (rawId.includes("hsu")) officePrefix = "HSU";
            else if (rawId.includes("srau")) officePrefix = "SRAU";
            else if (rawId.includes("misu")) officePrefix = "MISU";
            else if (rawId.includes("bau")) officePrefix = "BAU";
            displayRole = officePrefix !== "None" ? `${officePrefix} Admin` : "Admin";
          }

          return {
            id: u.id,
            name: u.name,
            email: u.email,
            role: displayRole,
            office: officePrefix,
            active: officePrefix !== "None",
            number: u.student_id_number
          };
        });
        setAccounts(unifiedAccounts);
      }
    } catch (err) { console.error("Identity lookup failed:", err); }
  }


  async function loadLiveOfficeMetrics() {
    try {
      const officeNames = ["HSU", "SRAU", "MISU", "BAU"];
      const statusPromises = officeNames.map(code => 
        fetch(`http://localhost:5000/api/superadmin/offices/${code}/status`).then(res => res.json())
      );
      const statuses = await Promise.all(statusPromises);

      const metricPromises = officeNames.map(code => fetchAdminAppointments(code));
      const results = await Promise.all(metricPromises);

      setOffices((prevOffices) =>
        prevOffices.map((office, idx) => {
          const officeRows = results[idx] || [];
          const currentStatus = statuses[idx]?.status || office.status;
          const doneCount = officeRows.filter(r => ["Claimed", "Served", "Done"].includes(r.status)).length;
          const noShowCount = officeRows.filter(r => r.status === "No-show").length;
          return { ...office, booked: officeRows.length, done: doneCount, noShow: noShowCount, status: currentStatus };
        })
      );
    } catch (err) { console.error(err); }
  }
  async function fetchLiveServicesMatrix() {
    try {
      const officesList = ["HSU", "SRAU", "MISU", "BAU"];
      const servicePromises = officesList.map(code => 
        fetch(`http://localhost:5000/api/admin/services/${code}`).then(res => res.json())
      );
      const results = await Promise.all(servicePromises);
      const mapped = results.flatMap((rows, idx) => 
        Array.isArray(rows) ? rows.map(r => ({ id: r.id, office: officesList[idx], service: r.service_name, fee: r.fee_text, processing: "Set by office", pickup: "Yes" })) : []
      );
      setServices(mapped);
    } catch (err) { console.error(err); }
  }

  async function loadRealTimeAnalytics() {
    try {
      const hoursRes = await fetch("http://localhost:5000/api/superadmin/analytics/busiest-hours");
      const hoursData = await hoursRes.json();
      if (Array.isArray(hoursData)) setBusiestHours(hoursData);

      const servicesRes = await fetch("http://localhost:5000/api/superadmin/analytics/requested-services");
      const servicesData = await servicesRes.json();
      if (Array.isArray(servicesData)) setRequestedServices(servicesData);
    } catch (err) { console.error(err); }
  }

     useEffect(() => {
    loadLiveOfficeMetrics();
    fetchLiveServicesMatrix();
    loadRealTimeAnalytics();
    if (section === "Accounts") loadCampusProfiles();
    fetchAuditLogs().then(liveLogs => { if (liveLogs) setAudit(liveLogs); });
  }, [section]);




  function logAction(action, user = "Super Admin") {
    const now = new Date();
    const date = [now.getFullYear(), String(now.getMonth() + 1).padStart(2, "0"), String(now.getDate()).padStart(2, "0")].join("-");
    const time = now.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
    setAudit(prev => [{ date, time, user, action }, ...prev]);
  }

  async function toggleOffice(name) {
    try {
      setNotice(`Updating office status for ${name}...`);
      const response = await fetch(`http://localhost:5000/api/superadmin/offices/${name}/toggle`, { method: "PUT" });
      const result = await response.json();
      if (response.ok) {
        setOffices(prev => prev.map(o => o.name === name ? { ...o, status: result.status } : o));
        logAction(`${name} office status changed to ${result.status}`);
        setNotice(`${name} status successfully updated to ${result.status.toLowerCase()}.`);
      }
    } catch (err) { setNotice("Database transaction failure: " + err.message); }
  }

   function go(item) { 
    const lowerItem = String(item || "").toLowerCase().trim();
    if (lowerItem === "home" || lowerItem === "logo" || lowerItem === "brand" || lowerItem === "appointments" || !item) {
      setSection("Overview");
    } else {
      setSection(item); 
    }
    setNotice(""); 
  }
  
        async function saveAccount(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const selectedOffice = String(form.get("office")).toLowerCase().trim();
    const targetRole = selectedOffice === "none" ? "student" : `${selectedOffice}-admin`;

    try {
      if (accountModal?.id) {
        setNotice("Synchronizing operational user clearance role parameter mappings...");
        const response = await fetch(`http://localhost:5000/api/superadmin/users/${accountModal.id}/role`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ role: targetRole })
        });
        if (!response.ok) throw new Error("Backend authorization modification failed.");
        logAction(`Modified authorization clearances for Account ID #${accountModal.id} to: ${targetRole}`);
        setNotice(`Clearance role index successfully updated to ${targetRole}.`);
      } 
      else {
        setNotice("Deploying fresh administrative profile registry blocks...");
        const response = await fetch("http://localhost:5000/api/superadmin/users", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: String(form.get("name") || "").trim(),
            email: String(form.get("email") || "").trim(),
            password: String(form.get("password") || ""),
            adminId: String(form.get("adminId") || "").trim(),
            office: String(selectedOffice).toLowerCase().trim()
          })
        });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Admin deployment failed.");
        logAction(`Registered new admin account profile for: ${String(form.get("name")).trim()}`);
        setNotice("Fresh staff credentials deployed and encrypted cleanly.");
      }

      setAccountModal(null);
      setShowPassword(false);
      loadCampusProfiles();
    } catch (err) {
      setNotice("Database transaction failure: " + err.message);
    }
  }



  function toggleAccount(account) {
    const active = !account.active;
    setAccounts(prev => prev.map(a => a.id === account.id ? { ...a, active } : a));
    logAction(`${active ? "Activated" : "Deactivated"} staff account: ${account.name}`);
    setNotice(`${account.name}'s account is now ${active ? "active" : "inactive"}.`);
  }

  const filteredAccounts = useMemo(() => {
    return accounts.filter(a => {
      const isStudent = String(a.role).toLowerCase().includes("student") || String(a.office).toLowerCase() === "none";
      const matchesSearch = `${a.name} ${a.email} ${a.role} ${a.office}`.toLowerCase().includes(accountSearch.toLowerCase());
      
      return !isStudent && matchesSearch;
    });
  }, [accounts, accountSearch]);

  
  const filteredAudit = useMemo(() => {
    return audit.filter(a => {
      const matchesSearch = `${a.date || ""} ${a.time} ${a.user} ${a.action}`.toLowerCase().includes(auditSearch.toLowerCase());
      const matchesFrom = !activityFrom || (a.date && a.date >= activityFrom);
      const matchesTo = !activityTo || (a.date && a.date <= activityTo);
      return matchesSearch && matchesFrom && matchesTo;
    });
  }, [audit, auditSearch, activityFrom, activityTo]);

  function downloadActivityCSV() {
    if (filteredAudit.length === 0) {
      setNotice("No activity records available to download.");
      return;
    }
    const headers = ["Date", "Time", "User", "Activity"];
    const escapeCSV = value => `"${String(value ?? "").replace(/"/g, '""')}"`;
    const rows = filteredAudit.map(a => [a.date || "", a.time || "", a.user || "", a.action || ""]);
    const csv = [headers.map(escapeCSV).join(","), ...rows.map(row => row.map(escapeCSV).join(","))].join("\r\n");
    const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `RTU-CCSAS-Activity-Log-${activityFrom || "all"}-to-${activityTo || "all"}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  const officeRows = officeFilter === "All offices" ? offices : offices.filter(o => o.name === officeFilter);

  return (
    <div className="super-admin-shell">
      <Navbar accountType="super-admin" adminSection={section} onAdminNavigate={go} />
      <main className="super-admin-main">
        <header className="sa-page-heading">
          <div>
            <p className="sa-eyebrow">RTU-CCSAS · SYSTEM MANAGEMENT</p>
            <h1>{section === "Audit log" ? "Activity Log" : section === "Forecast" ? "Traffic forecast" : section === "Accounts" ? "Accounts" : section === "Offices" ? "Office management" : "Super Admin overview"}</h1>
            <p>Monitor campus service offices, staff access, capacity, and system activity.</p>
          </div>
          <span className="sa-role-pill">Super Admin</span>
        </header>
        
        {notice && (
          <div className="sa-notice" role="status">
            <span>{notice}</span>
            <button onClick={() => setNotice("")} aria-label="Dismiss notification">×</button>
          </div>
        )}

        {section === "Overview" && (
          <>
            <div className="sa-stat-grid">
              <article className="sa-stat sa-blue"><span>Appointments today</span><strong>{offices.reduce((n, o) => n + o.booked, 0)}</strong><small>Across all offices</small></article>
              <article className="sa-stat sa-green"><span>Completed today</span><strong>{offices.reduce((n, o) => n + o.done, 0)}</strong><small>Marked as done</small></article>
              <article className="sa-stat sa-red"><span>No-shows today</span><strong>{offices.reduce((n, o) => n + o.noShow, 0)}</strong><small>Across all offices</small></article>
              <article className="sa-stat sa-neutral"><span>Open offices</span><strong>{offices.filter(o => o.status === "Open").length}<em> / {offices.length}</em></strong><small>Office availability</small></article>
            </div>
            
            <section className="sa-panel">
              <div className="sa-panel-heading">
                <div><h2>Appointments today by office</h2><p>Quick overview of workload and availability.</p></div>
                <button className="sa-button sa-button-light" type="button" onClick={() => go("Offices")}>Manage offices</button>
              </div>
              <div className="sa-table-wrap">
                <table>
                  <thead><tr><th>Office</th><th>Booked</th><th>Done</th><th>No-show</th><th>Status</th><th>Action</th></tr></thead>
                  <tbody>
                    {offices.map(o => (
                      <tr key={o.name}>
                        <td><strong>{o.name}</strong></td>
                        <td>{o.booked}</td>
                        <td>{o.done}</td>
                        <td>{o.noShow}</td>
                        <td><span className={`sa-status ${o.status === "Open" ? "is-open" : "is-closed"}`}>{o.status}</span></td>
                        <td><button type="button" className="sa-text-button" onClick={() => { setOfficeFilter(o.name); go("Offices"); }}>View office</button></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
            
            <div className="sa-two-grid">
              <section className="sa-panel">
                <div className="sa-panel-heading"><div><h2>Busiest hours</h2><p>Live allocation metrics tracking directly from transaction logs.</p></div></div>
                <div className="sa-mini-chart">
                  {busiestHours.length > 0 ? busiestHours.map(x => (
                    <div className="sa-bar-col" key={x.t}><div className="sa-bar" style={{height:`${x.v}%`}} title={`${x.rawCount} bookings`} /><small>{x.t}</small></div>
                  )) : <p className="sa-empty-text">No active data points to plot.</p>}
                </div>
              </section>
              <section className="sa-panel">
                <div className="sa-panel-heading"><div><h2>Most requested services</h2><p>Live rank aggregation based on structural system demand charts.</p></div></div>
                <div className="sa-service-rank">
                  {requestedServices.length > 0 ? requestedServices.map(x => (
                    <div key={x.rank}><span className="sa-rank">{x.rank}</span><span>{x.name}</span><b>{x.demand}</b></div>
                  )) : <p className="sa-empty-text">No data entries logged yet.</p>}
                </div>
              </section>
            </div>
          </>
        )}
        {section === "Offices" && (
          <>
            <section className="sa-panel">
              <div className="sa-panel-heading">
                <div><h2>Office status and rules</h2><p>Review each office's booking policy, capacity, no-show rule, and walk-in availability.</p></div>
                <label className="sa-filter-label">Office
                  <select value={officeFilter} onChange={e => setOfficeFilter(e.target.value)}>
                    <option>All offices</option>
                    {offices.map(o => <option key={o.name}>{o.name}</option>)}
                  </select>
                </label>
              </div>
              <div className="sa-table-wrap">
                <table>
                  <thead><tr><th>Office</th><th>Booking</th><th>Capacity</th><th>No-show</th><th>Walk-ins</th><th>Slots managed by</th><th>Status</th><th>Action</th></tr></thead>
                  <tbody>
                    {officeRows.map(o => (
                      <tr key={o.name}>
                        <td><strong>{o.name}</strong></td><td>{o.booking}</td><td className="sa-capacity-cell">{o.capacity}</td><td>{o.noShowRule}</td><td>{o.walkIns}</td><td>{o.managedBy}</td>
                        <td><span className={`sa-status ${o.status === "Open" ? "is-open" : "is-closed"}`}>{o.status}</span></td>
                        <td><button type="button" className="sa-button sa-button-small" onClick={() => toggleOffice(o.name)}>{o.status === "Open" ? "Close office" : "Open office"}</button></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            <section className="sa-panel">
              <div className="sa-panel-heading"><div><h2>Verification fields by office</h2><p>Reference fields shown to staff at the counter.</p></div></div>
              <div className="sa-table-wrap">
                <table>
                  <thead><tr><th>Office</th><th>Fields shown to staff</th></tr></thead>
                  <tbody>
                    <tr><td><strong>SRAU</strong></td><td>Name, student number, program, dates of attendance</td></tr>
                    <tr><td><strong>MISU</strong></td><td>Name</td></tr>
                    <tr><td><strong>HSU</strong></td><td>Name, student number</td></tr>
                    <tr><td><strong>BAU</strong></td><td>Name, student number, specific product</td></tr>
                  </tbody>
                </table>
              </div>
            </section>

            <section className="sa-panel">
              <div className="sa-panel-heading"><div><h2>Services, fees, and processing</h2><p>Live service parameters tracking directly from database tables.</p></div></div>
              <div className="sa-table-wrap">
                <table>
                  <thead><tr><th>Office</th><th>Service</th><th>Dynamic Fee Reference</th><th>Processing</th><th>Pickup</th></tr></thead>
                  <tbody>
                    {services.map((s) => (
                      <tr key={`${s.office}-${s.id}`}>
                        <td>{s.office}</td>
                        <td>{s.service}</td>
                        <td><strong>₱{parseFloat(s.fee || 0).toFixed(2)}</strong></td>
                        <td>{s.processing}</td>
                        <td>{s.pickup}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </>
        )}

           {section === "Accounts" && (
          <section className="sa-panel">
            <div className="sa-panel-heading">
              <div>
                <h2>Staff accounts and roles</h2>
                <p>Search, add, edit, and activate or deactivate office staff accounts.</p>
              </div>
              <button className="sa-button" type="button" onClick={() => setAccountModal({})}>
                + Add staff
              </button>
            </div>
            <div className="sa-toolbar">
              <input value={accountSearch} onChange={e => setAccountSearch(e.target.value)} placeholder="Search name, email, role, or office" aria-label="Search staff accounts" />
              <span>{filteredAccounts.length} account{filteredAccounts.length === 1 ? "" : "s"}</span>
            </div>
            <div className="sa-table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Email</th>
                    <th>Role</th>
                    <th>Office</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredAccounts.map(a => (
                    <tr key={a.id}>
                      <td><strong>{a.name}</strong></td>
                      <td>{a.email}</td>
                      <td>{a.role}</td>
                      <td>{a.office}</td>
                      <td>
                        <span className={`sa-status ${a.office !== "None" ? "is-open" : "is-closed"}`}>
                          {a.office !== "None" ? "Active Staff" : "Student"}
                        </span>
                      </td>
                      <td>
                        <div className="sa-actions">
                          <button className="sa-text-button" type="button" onClick={() => setAccountModal(a)}>
                            Manage Role Perms
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {filteredAccounts.length === 0 && <p className="sa-empty">No staff accounts match that search.</p>}
            </div>
          </section>
        )}

        {section === "Forecast" && (
          <>
            <section className="sa-panel">
              <div className="sa-panel-heading">
                <div><h2>Traffic forecast</h2><p>Compare this week's appointments with an illustrative forecast for next week.</p></div>
                <label className="sa-filter-label">Office<select value={forecastOffice} onChange={e => setForecastOffice(e.target.value)}>{offices.map(o => <option key={o.name}>{o.name}</option>)}</select></label>
              </div>
              <div className="sa-legend"><span><i className="sa-legend-current"/> This week</span><span><i className="sa-legend-forecast"/> Forecast next week</span></div>
              <div className="sa-forecast-chart">{[{d:"Mon",a:62,b:72},{d:"Tue",a:70,b:80},{d:"Wed",a:66,b:76},{d:"Thu",a:78,b:90},{d:"Fri",a:85,b:92}].map(x => <div className="sa-forecast-day" key={x.d}><div className="sa-forecast-bars"><div className="sa-forecast-bar current" style={{height:`${x.a}%`}}/><div className="sa-forecast-bar forecast" style={{height:`${x.b}%`}}/></div><span>{x.d}</span></div>)}</div>
            </section>
            <section className="sa-panel">
              <div className="sa-panel-heading"><div><h2>Expected next week vs capacity</h2><p>Planning estimates from the HTML design reference.</p></div></div>
              <div className="sa-table-wrap">
                <table>
                  <thead><tr><th>Office</th><th>Expected</th><th>Capacity</th><th>Status</th></tr></thead>
                  <tbody>
                    <tr><td><strong>SRAU</strong></td><td>410</td><td>375–500</td><td><span className="sa-status is-warning">Near limit</span></td></tr>
                    <tr><td><strong>MISU</strong></td><td>190</td><td>300+</td><td><span className="sa-status is-open">OK</span></td></tr>
                    <tr><td><strong>HSU</strong></td><td>260</td><td>300–500</td><td><span className="sa-status is-open">OK</span></td></tr>
                    <tr><td><strong>BAU</strong></td><td>520</td><td>Per product</td><td><span className="sa-status is-closed">Peak Wednesday</span></td></tr>
                  </tbody>
                </table>
              </div>
            </section>
          </>
        )}

        {section === "Audit log" && (
          <section className="sa-panel">
            <div className="sa-panel-heading"><div><h2>Activity Log</h2><p>Review and download recorded administrative activities.</p></div></div>
            <div className="sa-activity-filters">
              <input type="text" value={auditSearch} onChange={e => setAuditSearch(e.target.value)} placeholder="Search date, user, or activity" aria-label="Search activity log" />
              <label>From<input type="date" value={activityFrom} max={activityTo || undefined} onChange={e => setActivityFrom(e.target.value)} /></label>
              <label>To<input type="date" value={activityTo} min={activityFrom || undefined} onChange={e => setActivityTo(e.target.value)} /></label>
              <button type="button" className="sa-button" onClick={downloadActivityCSV}>Download CSV</button>
            </div>
            <div className="sa-activity-summary">{filteredAudit.length} activity record{filteredAudit.length === 1 ? "" : "s"}</div>
            <div className="sa-table-wrap">
              <table>
                <thead><tr><th>Date</th><th>Time</th><th>User</th><th>Activity</th></tr></thead>
                <tbody>
                  {filteredAudit.map((a, i) => (
                    <tr key={`${a.date}-${a.time}-${a.user}-${i}`}>
                      <td>{a.date || "Date unavailable"}</td><td>{a.time}</td><td>{a.user}</td><td>{a.action}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {filteredAudit.length === 0 && <p className="sa-empty">No activity records match your selected filters.</p>}
            </div>
          </section>
        )}

        <div className="sa-data-note-container"><p className="sa-data-note">Connected to live RTU-CCSAS MySQL database and Python NLP audit engine.</p></div>
      </main>
                      {accountModal && (
      <div className="sa-modal-backdrop" role="presentation" onMouseDown={e => { if (e.target === e.currentTarget) setAccountModal(null); }}>
        <section className="sa-modal" role="dialog" aria-modal="true" aria-labelledby="sa-account-modal-title">
          <button className="sa-modal-close" type="button" onClick={() => { setAccountModal(null); setShowPassword(false); }} aria-label="Close dialog">×</button>
          <h2 id="sa-account-modal-title">{accountModal.id ? "Modify Account Clearance Roles" : "Deploy Fresh Staff Credentials"}</h2>
          <p>{accountModal.id ? "Assign administrative access privileges to this profile." : "Create a new administrative user profile below."}</p>
          <form onSubmit={saveAccount}>
            {!accountModal.id && (
              <>
                <label>Full name<input name="name" placeholder="e.g. Maria Santos" required /></label>
                <label>Email address<input name="email" type="email" placeholder="e.g. maria@rtu.edu.ph" required /></label>
                <label>Admin ID / User Identifier<input name="adminId" placeholder="e.g. MISU-ADMIN-01 or unique string text" required /></label>
                
                <label>Temporary Account Password
                  <input name="password" type={showPassword ? "text" : "password"} placeholder="••••••••" required />
                </label>

                <label style={{ display: "flex", alignItems: "center", gap: "8px", flexDirection: "row", cursor: "pointer", marginTop: "4px", fontSize: "13px" }}>
                  <input type="checkbox" checked={showPassword} onChange={e => setShowPassword(e.target.checked)} style={{ width: "auto", margin: 0 }} />
                  <span>Show password string characters</span>
                </label>
              </>
            )}
            {accountModal.id && (
              <label>
                System Admin Identifier (ID)
                <input disabled value={accountModal.office === "SYSTEM" ? "SYS-MASTER-01" : (accountModal.number || `ADM-${String(accountModal.id).padStart(4, "0")}`)} />
              </label>
            )}
               <label style={{ marginTop: "12px" }}>
              Assign Office Access Clearance
              <select name="office" defaultValue={accountModal.id ? String(accountModal.office || "none").toLowerCase().trim() : "hsu"}>
                <option value="none">None (Revoke Admin Privileges / Student Role)</option>
                <option value="hsu">Health Services Unit (HSU)</option>
                <option value="srau">University Registrar's Office (SRAU)</option>
                <option value="misu">Management Information Systems Unit (MISU)</option>
                <option value="bau">Business Affairs Unit (BAU)</option>
              </select>
            </label>


            <div className="sa-modal-actions">
              <button type="button" className="sa-button sa-button-light" onClick={() => { setAccountModal(null); setShowPassword(false); }}>Cancel</button>
              <button className="sa-button" type="submit">Deploy Role Permissions</button>
            </div>
          </form>
        </section>
      </div>
    )}

    </div>
  );
}
