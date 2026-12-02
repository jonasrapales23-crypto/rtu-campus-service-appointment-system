import { useState, useEffect } from "react";
import Navbar from "../navbar/Navbar.jsx";
import Footer from "../components/Footer.jsx";
import { offices } from "../data/offices.js";
import "../styles/Login.css";
import "../styles/Home.css";

export default function Home() {
  const [selectedOffice, setSelectedOffice] = useState(null);
  const [message, setMessage] = useState("");
  
  // Real-time Office Toggle Trackers State
  const [officeStatuses, setOfficeStatuses] = useState({
    HSU: "Open", SRAU: "Open", MISU: "Open", BAU: "Open"
  });

  useEffect(() => {
    const officeNames = ["HSU", "SRAU", "MISU", "BAU"];
    
    // Queries individual status flags directly from your live Express database routes
    Promise.all(
      officeNames.map(code => 
        fetch(`http://localhost:5000/api/superadmin/offices/${code}/status`)
          .then(res => res.json())
          .catch(() => ({ status: "Open" }))
      )
    ).then(results => {
      const statusMap = {};
      officeNames.forEach((code, idx) => {
        statusMap[code] = results[idx]?.status || "Open";
      });
      setOfficeStatuses(statusMap);
    });
  }, []);

  function handleOfficeClick(office) {
    // If the SuperAdmin closed this department, completely ignore selections
    if (officeStatuses[office.code] === "Closed") return;
    setSelectedOffice(office.code);
    setMessage("");
  }

  function handleOfficeKeyDown(event, office) {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      handleOfficeClick(office);
    }
  }
  function handleBookNow() {
    if (!selectedOffice) {
      setMessage("Please select an office before clicking Book now.");
      return;
    }

    if (officeStatuses[selectedOffice] === "Closed") {
      setMessage("Halt: The selected office is currently closed for administrative operations.");
      return;
    }

    const office = offices.find((item) => item.code === selectedOffice);
    if (office?.path) {
      window.location.href = office.path;
    }
  }

  return (
    <div className="site-shell">
      <Navbar activePage="home" />

      <main className="home-main">
        <section className="home-intro" id="about">
          <h1>What is RTU-CCSAS?</h1>
          <div className="home-hero">
            <h2>Skip the long lines at RTU</h2>
            <p>
              RTU-CCSAS is a centralized appointment system for campus services. 
              Search for what you need, send your request and requirements ahead 
              of time, and pick a pickup schedule. You get a control number to bring to the office.
            </p>
          </div>
        </section>

        <section className="offices-section">
          <h2>Offices and services offered</h2>
          <p className="office-selection-hint">Select an office to continue with your booking.</p>

          <div className="office-grid">
            {offices.map((office) => {
              const isClosed = officeStatuses[office.code] === "Closed";
              const isSelected = selectedOffice === office.code && !isClosed;

              return (
                <article
                  key={office.code}
                  className={`office-card clickable-office ${isSelected ? "selected-office" : ""} ${isClosed ? "office-card-disabled" : ""}`}
                  role="button"
                  tabIndex={isClosed ? -1 : 0}
                  aria-pressed={isSelected}
                  aria-disabled={isClosed}
                  onClick={() => handleOfficeClick(office)}
                  onKeyDown={(event) => handleOfficeKeyDown(event, office)}
                  style={isClosed ? { opacity: 0.5, backgroundColor: "#f3f4f6", border: "1px solid #d1d5db", cursor: "not-allowed", pointerEvents: "none" } : {}}
                >
                  <h3>{office.code}</h3>
                  <p className="office-name">{office.name}</p>
                  <p className="office-services">{office.services}</p>

                  <div className="office-badges">
                    <span 
                      className="status-badge" 
                      style={isClosed ? { backgroundColor: "#ef4444" } : {}}
                    >
                      {isClosed ? "Unavailable Today" : office.status}
                    </span>
                    <span className="booking-badge">{office.booking}</span>
                  </div>
                </article>
              );
            })}
          </div>

          <div className="book-now-row">
            <div className="book-now-content">
              {message && <p className="booking-message" role="status">{message}</p>}
              <button type="button" className="book-now-button" onClick={handleBookNow}>
                Book now
              </button>
            </div>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}
