import { useState } from "react";
import Navbar from "../navbar/Navbar.jsx";
import Footer from "../components/Footer.jsx";
import "../styles/Login.css"; 
import "../styles/Srau.css"; 

export default function VerifyDocument() {
  const [expectedType, setExpectedType] = useState("valid_id");
  const [studentNames, setStudentNames] = useState("");
  const [selectedFile, setSelectedFile] = useState(null);
  
  // React processing and validation feedback metrics states
  const [loading, setLoading] = useState(false);
  const [verdictSheet, setVerdictSheet] = useState(null);
  const [errorBanner, setErrorMessage] = useState("");

  function handleFileChange(event) {
    const file = event.target.files[0];
    if (file && file.size > 5 * 1024 * 1024) {
      setErrorMessage("File exceeds the maximum limit restriction of 5MB.");
      setSelectedFile(null);
      return;
    }
    setSelectedFile(file);
    setErrorMessage("");
  }

  async function handleVerify(event) {
    event.preventDefault();
    if (!selectedFile) {
      setErrorMessage("Please upload an image file first.");
      return;
    }

    setLoading(true);
    setErrorMessage("");
    setVerdictSheet(null);

    // Constructing a native multi-part form data array payload body matching FastAPI Form attributes
    const formData = new FormData();
    formData.append("expected", expectedType);
    formData.append("names", studentNames.trim());
    formData.append("file", selectedFile);

    try {
      const response = await fetch("http://localhost:8000/verify-document", {
        method: "POST",
        body: formData // Explicitly pass the multi-part container boundary without standard JSON content headers
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || "OCR verification matrix failed to parse input.");
      }

      setVerdictSheet(data);
    } catch (err) {
      setErrorMessage(err.message);
    } finally {
      setLoading(false);
    }
  }
  return (
    <div className="site-shell">
      <Navbar />

      <main className="login-main" style={{ padding: "40px 20px" }}>
        <section className="login-card" style={{ maxWidth: "600px", width: "100%" }}>
          <h1 id="login-heading">🤖 AI Document Verifier</h1>
          <p className="muted" style={{ marginBottom: "20px", fontSize: "14px", color: "#6b7280" }}>
            Optical character recognition and layout classification analysis engine.
          </p>

          <form onSubmit={handleVerify}>
            <div className="input-group">
              <label>Target Verification Classification Class</label>
              <select 
                value={expectedType} 
                onChange={(e) => setExpectedType(e.target.value)}
                disabled={loading}
                style={{ width: "100%", padding: "10px", borderRadius: "6px", border: "1px solid #ccc" }}
              >
                <option value="valid_id">Valid Student ID Card</option>
                <option value="authorization_letter">Official Authorization Letter</option>
              </select>
            </div>

            <div className="input-group" style={{ marginTop: "15px" }}>
              <label>Expected Verification Profile Names</label>
              <input 
                type="text" 
                placeholder="e.g. Juan Dela Cruz, Maria Santos (Comma-separated)" 
                required 
                value={studentNames} 
                onChange={(e) => setStudentNames(e.target.value)} 
                disabled={loading} 
              />
            </div>

            <div className="input-group" style={{ marginTop: "15px" }}>
              <label>Upload Document Capture Screenshot Image (JPG/PNG only, Max 5MB)</label>
              <input 
                type="file" 
                accept="image/jpeg, image/png"
                required 
                onChange={handleFileChange} 
                disabled={loading} 
                style={{ border: "none", padding: "5px 0" }}
              />
            </div>

            {errorBanner && (
              <p className="form-message" style={{ color: "#b4232c", fontWeight: "bold", margin: "15px 0" }}>
                 {errorBanner}
              </p>
            )}

            <button 
              type="submit" 
              className="login-button" 
              disabled={loading || !selectedFile}
              style={{ marginTop: "20px" }}
            >
              {loading ? "Running Computer Vision Matrix..." : "Analyze & Verify Document"}
            </button>
          </form>

          {/* OCR RESULT VERDICT ANALYTICS INFERENCE PANEL */}
            {verdictSheet && (
            <div style={{ marginTop: "30px", padding: "20px", borderRadius: "8px", borderLeft: `5px solid ${verdictSheet.verdict === "accepted" ? "#10b981" : "#b4232c"}`, background: "#f9fafb" }}>
              <h2 style={{ fontSize: "18px", margin: "0 0 10px 0", color: verdictSheet.verdict === "accepted" ? "#10b981" : "#b4232c" }}>
                {verdictSheet.verdict === "accepted" ? "✅ Document Verified & Accepted" : "❌ Document Inspection Rejected"}
              </h2>

              {/* FIXED STRUCTURAL LOOKUP PATH MATCHES */}
              {verdictSheet.readable === false ? (
                <p style={{ margin: 0, fontSize: "14px", color: "#b4232c", fontWeight: "bold" }}>
                  Image Processing Error: Document is unreadable or text quality is too low.
                </p>
              ) : (
                <div style={{ fontSize: "14px", display: "flex", flexDirection: "column", gap: "8px" }}>
                  <p><strong>Detected Structural Type:</strong> <span className="misu-badge" style={{ padding: "3px 8px", fontSize: "12px", background: "#e5e7eb" }}>{verdictSheet.detected_type}</span> ({Math.round(verdictSheet.type_confidence * 100)}% match confidence)</p>
                  
                  <div>
                    <strong style={{ display: "block", marginBottom: "5px" }}>Fuzzy String Name Match Scorecard Grid:</strong>
                    <ul style={{ margin: 0, paddingLeft: "20px", display: "flex", flexDirection: "column", gap: "4px" }}>
                      {verdictSheet.name_scores?.map((scoreObj, idx) => (
                        <li key={idx}>
                          <b>{scoreObj.name}</b>: {scoreObj.score}% token match similarity 
                          <span style={{ marginLeft: "8px", color: scoreObj.score >= 85 ? "#10b981" : "#b4232c", fontWeight: "bold" }}>
                            ({scoreObj.score >= 85 ? "Pass" : "Fail"})
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  {verdictSheet.reasons?.length > 0 && (
                    <div style={{ marginTop: "10px", padding: "10px", background: "#fef2f2", borderRadius: "6px" }}>
                      <strong style={{ color: "#b4232c", display: "block", marginBottom: "4px" }}>System Rejection Log Flags:</strong>
                      {verdictSheet.reasons.map((r, idx) => <p key={idx} style={{ margin: 0, color: "#b4232c", fontSize: "13px" }}>• {r}</p>)}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </section>
      </main>

      <Footer />
    </div>
  );
}
