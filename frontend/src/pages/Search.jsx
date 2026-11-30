import { useEffect, useState } from "react";
import Navbar from "../navbar/Navbar.jsx";
import { searchServices } from "../data/serviceCatalog.js";
import { offices } from "../data/offices.js";
import "../styles/Login.css";
import "../styles/Srau.css";
import "../styles/Features.css";

export default function Search() {
  const urlQuery = new URLSearchParams(window.location.search).get("q") ?? "";
  
  // React structural states for live machine learning data-binding
  const [nlpResults, setNlpResults] = useState([]);
  const [isConfident, setIsConfident] = useState(false);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!urlQuery.trim()) {
      setNlpResults([]);
      setIsConfident(false);
      return;
    }

    setLoading(true);
    
    // Connect directly to your FastAPI nlp-service running on port 8000
    fetch("http://localhost:8000/search", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: urlQuery })
    })
      .then((res) => {
        if (!res.ok) throw new Error("NLP Service offline");
        return res.json();
      })
      .then((data) => {
        setIsConfident(data.confident);
        
        // Map the model's text classifications back to your application's service options catalog assets
        if (data.results && data.results.length > 0) {
          const mappedAssets = data.results.map((nlpItem) => {
            const staticCatalogMatches = searchServices(nlpItem.service);
            const basicFallbackMatch = staticCatalogMatches[0] || {
              name: nlpItem.service,
              officeCode: "GENERAL",
              requirements: "Standard validation parameters required",
              fee: "₱0.00",
              processing: "1-3 Working Days",
              path: "/home",
              mode: "booked"
            };
            // Inject the dynamic model confidence rating directly onto your layout view properties matrix
            return { ...basicFallbackMatch, aiConfidence: nlpItem.confidence };
          });
          setNlpResults(mappedAssets);
        } else {
          setNlpResults([]);
        }
      })
      .catch((err) => {
        console.warn("[NLP Search Fallback] Python engine down. Reverting to local text index patterns:", err);
        // Fallback gracefully to your native local filter script to ensure 100% demo uptime
        setNlpResults(searchServices(urlQuery));
        setIsConfident(false);
      })
      .finally(() => {
        setLoading(false);
      });
  }, [urlQuery]);
  return (
    <div className="site-shell">
      <Navbar />

      <main className="srau-main">
        <h1 className="srau-title">Results for "{urlQuery}"</h1>
        
        {/* Dynamic visual indicator during machine learning inference loops */}
        {loading && <p className="srau-fee-note" style={{ color: "#2442c5", fontWeight: "bold" }}>🤖 AI Model processing input classification matrices...</p>}

        {!loading && nlpResults.length === 0 && (
          <>
            <p className="srau-fee-note">
              No university campus services match that search query. Try typing a different phrase, or pick an operational office hub window down below.
            </p>

            <div className="srau-service-grid">
              {offices.map((office) => (
                <a
                  key={office.code}
                  className="srau-service-option srau-link-tile"
                  href={office.path}
                >
                  {office.code} · {office.name}
                </a>
              ))}
            </div>
          </>
        )}

        {!loading && nlpResults.map((item, index) => (
          <article
            className="appt-card"
            key={`${item.officeCode}-${item.name}-${index}`}
          >
            <div className="appt-main">
              <strong>
                {item.name}
                {index === 0 && isConfident && (
                  <span className="appt-badge ok search-best" style={{ background: "#10b981", color: "#fff", marginLeft: "10px" }}>
                    🤖 AI Best Match
                  </span>
                )}
                {item.aiConfidence !== undefined && (
                  <small style={{ marginLeft: "8px", color: "#6b7280", fontWeight: "normal" }}>
                    ({Math.round(item.aiConfidence * 100)}% match)
                  </small>
                )}
              </strong>
              <span>
                {[
                  item.officeCode,
                  item.requirements,
                  item.fee || item.feeText,
                  item.processing,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </span>
            </div>

            <a
              className="srau-generate-button srau-book-link"
              href={item.path ? `${item.path}?service=${encodeURIComponent(item.name)}` : "/home"}
            >
              {item.mode === "walkin" ? "View" : "Book"}
            </a>
          </article>
        ))}

        {!loading && nlpResults.length > 0 && (
          <p className="srau-help" style={{ marginTop: "20px", color: "#4b5563" }}>
             Powered by the RTU-CCSAS NLP Engine. Results are ranked dynamically based on text semantic similarities.
          </p>
        )}
      </main>
    </div>
  );
}
