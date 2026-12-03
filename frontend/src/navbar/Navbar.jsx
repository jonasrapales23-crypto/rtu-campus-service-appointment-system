import { useState } from "react";
import "./Navbar.css";

export default function Navbar({ activePage = "", accountType = "student", adminSection = "Dashboard", onAdminNavigate }) {
  const [search, setSearch] = useState(() =>
    window.location.pathname === "/search"
      ? (new URLSearchParams(window.location.search).get("q") ?? "")
      : ""
  );
  const [menuOpen, setMenuOpen] = useState(false);

  const isLoginPage = 
    window.location.pathname === "/login" || 
    window.location.pathname === "/register" || 
    window.location.pathname === "/";

  function handleSearch(event) {
    event.preventDefault();
    const query = search.trim();
    if (query) {
      window.location.href = `/search?q=${encodeURIComponent(query)}`;
    }
  }

  function handleLogout() {
    localStorage.clear();
    sessionStorage.clear();
    window.location.href = "/login";
  }

  function handleLogoClick(event) {
    // Intercepts link to handle internal state transitions rather than blank page reloads
    event.preventDefault();
    if (["srau-admin", "misu-admin", "hsu-admin", "bau-admin"].includes(accountType)) {
      onAdminNavigate?.("Dashboard");
    } else {
      window.location.href = isLoginPage ? "/login" : "/home";
    }
  }

  // Administrative Navigation View Layer
  if (["srau-admin", "misu-admin", "hsu-admin", "bau-admin", "super-admin"].includes(accountType)) {
    const adminLinks = 
      accountType === "bau-admin" 
        ? ["Dashboard", "Appointments", "Slots", "Products", "Reports"]
        : accountType === "misu-admin" 
          ? ["Dashboard", "Queue", "Requests", "Records", "Services", "Reports"] 
          : accountType === "hsu-admin" 
            ? ["Dashboard", "Queue", "Bookings", "Slots", "Services", "Reports"]
            : accountType === "super-admin"
              ? ["Overview", "Offices", "Accounts", "Forecast", "Audit log"]
              : ["Dashboard", "Queue", "Requests", "Slots", "Services", "Reports"];
            
    return (
      <header className="navbar shared-admin-navbar">
        <img className="navbar-logo" src="/rtu-logo.png" alt="Rizal Technological University logo" />
        <a className="brand" href="/home" onClick={handleLogoClick}>
          <span className="brand-name">RTU-CCSAS</span>
        </a>
        <nav className="nav-links admin-nav-links">
          {adminLinks.map((item) => (
            <button key={item} type="button" className={adminSection === item ? "active-nav" : ""} onClick={() => onAdminNavigate?.(item)}>{item}</button>
          ))}
          <button className="logout-button" type="button" onClick={handleLogout}>Log out</button>
        </nav>
        <button className="nav-burger" type="button" onClick={() => setMenuOpen((open) => !open)}>☰</button>
        {menuOpen && (
          <nav className="nav-drawer">
            {adminLinks.map((item) => <button key={item} type="button" className={adminSection === item ? "active-nav" : ""} onClick={() => { onAdminNavigate?.(item); setMenuOpen(false); }}>{item}</button>)}
            <button type="button" onClick={handleLogout}>Log out</button>
          </nav>
        )}
      </header>
    );
  }
  // Standard Student Navigation View Layer
  return (
    <header className="navbar">
      <img className="navbar-logo" src="/rtu-logo.png" alt="Rizal Technological University logo" />
      <a className="brand" href={isLoginPage ? "/login" : "/home"} onClick={handleLogoClick}>
        <span className="brand-name">RTU-CCSAS</span>
      </a>
      <form className="service-search" onSubmit={handleSearch}>
        <button type="submit">🔍</button>
        <input type="search" placeholder="What service do you need?" value={search} onChange={(event) => setSearch(event.target.value)} />
      </form>
      <button className="nav-burger" type="button" onClick={() => setMenuOpen((open) => !open)}>☰</button>
      <nav className="nav-links">
        <a href={isLoginPage ? "/login" : "/home"} className={activePage === "home" ? "active-nav" : ""}>Home</a>
        <a href={isLoginPage ? "/login#about" : "/home#about"}>About</a>
        {!isLoginPage && (
          <>
            <a href="/appointments" className={activePage === "appointments" ? "active-nav" : ""}>My Appointments</a>
            <button className="logout-button" type="button" onClick={handleLogout}>Logout</button>
          </>
        )}
      </nav>
      {menuOpen && <nav className="nav-drawer">
        <a href={isLoginPage ? "/login" : "/home"}>Home</a>
        {!isLoginPage && (
          <>
            <a href="/appointments">My Appointments</a>
            <a href="/appointments?tab=history">History</a>
            <button type="button" onClick={handleLogout}>Logout</button>
          </>
        )}
      </nav>}
    </header>
  );
}
