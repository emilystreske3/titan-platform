import React, { useState, useEffect, useMemo } from "react";
import html2canvas from "html2canvas";
import jsPDF from "jspdf";

const API = "http://localhost:5050";

/* ✅ COLORS */
function getSeverityColor(severity) {
  return severity === "High" ? "#ef4444" :
         severity === "Medium" ? "#f59e0b" : "#22c55e";
}

/* ✅ TEMPLATES */
const templates = {
  standard: 1,
  premium: 1.25,
  enterprise: 1.5
};

export default function App() {
  const [file, setFile] = useState(null);
  const [result, setResult] = useState(null);

  const [token, setToken] = useState(localStorage.getItem("token") || "");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const [clientName, setClientName] = useState("");
  const [companyName, setCompanyName] = useState("Titan Technology");
  const [logoUrl, setLogoUrl] = useState("");
  const [clients, setClients] = useState([]);

  const [template, setTemplate] = useState("standard");

  const loggedIn = !!token;

  /* ✅ LOGIN */
  const login = async () => {
    const res = await fetch(`${API}/api/login`, {
      method: "POST",
      headers: {"Content-Type":"application/json"},
      body: JSON.stringify({ email, password })
    });

    const data = await res.json();

    if (data.token) {
      setToken(data.token);
      localStorage.setItem("token", data.token);
    }
  };

  /* ✅ LOAD CLIENTS FROM DB */
  const loadClients = async () => {
    const res = await fetch(`${API}/api/clients`, {
      headers: { Authorization: token }
    });

    const data = await res.json();
    setClients(data);
  };

  useEffect(() => {
    if (token) loadClients();
  }, [token]);

  /* ✅ SAVE CLIENT */
  const saveClient = async () => {
    await fetch(`${API}/api/clients`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: token
      },
      body: JSON.stringify({
        name: clientName,
        company: companyName,
        logo: logoUrl
      })
    });

    loadClients();
  };

  /* ✅ ANALYZE */
  const analyze = async () => {
    const formData = new FormData();
    formData.append("file", file);

    const res = await fetch(`${API}/api/analyze-file`, {
      method: "POST",
      body: formData
    });

    const data = await res.json();
    setResult(data);
  };

  /* ✅ PRICING */
  const adjustedFindings = useMemo(() => {
    if (!result) return [];
    return result.findings.map(f => ({
      ...f,
      adjustedPrice: Math.round(f.estimatedPrice * templates[template])
    }));
  }, [result, template]);

  const total = adjustedFindings.reduce((sum, f) => sum + f.adjustedPrice, 0);

  /* ✅ EXPORT */
  const exportPDF = async () => {
    const element = document.getElementById("report");
    const canvas = await html2canvas(element);
    const img = canvas.toDataURL("image/png");

    const pdf = new jsPDF();
    pdf.addImage(img, "PNG", 0, 0, 210, 295);
    pdf.save(`${clientName || "Client"}-Proposal.pdf`);
  };

  /* ❌ LOGIN SCREEN */
  if (!loggedIn) {
    return (
      <div style={{ padding: 40 }}>
        <h2>Login</h2>
        <input placeholder="Email" onChange={e => setEmail(e.target.value)} />
        <input placeholder="Password" type="password" onChange={e => setPassword(e.target.value)} />
        <button onClick={login}>Login</button>
      </div>
    );
  }

  /* ✅ MAIN APP */
  return (
    <div style={styles.page}>
      <h1>Titan SaaS Platform</h1>

      {/* CLIENT */}
      <div>
        <input placeholder="Client Name" value={clientName} onChange={e => setClientName(e.target.value)} />
        <input placeholder="Company" value={companyName} onChange={e => setCompanyName(e.target.value)} />
        <input placeholder="Logo URL" value={logoUrl} onChange={e => setLogoUrl(e.target.value)} />

        <button onClick={saveClient}>Save Client</button>

        <select onChange={e => {
          const c = clients.find(x => x.id === e.target.value);
          if (c) {
            setClientName(c.name);
            setCompanyName(c.company);
            setLogoUrl(c.logo);
          }
        }}>
          <option>Select Client</option>
          {clients.map(c => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </select>
      </div>

      {/* TEMPLATE */}
      <select onChange={e => setTemplate(e.target.value)}>
        <option value="standard">Standard</option>
        <option value="premium">Premium</option>
        <option value="enterprise">Enterprise</option>
      </select>

      {/* FILE */}
      <input type="file" onChange={e => setFile(e.target.files[0])} />
      <button onClick={analyze}>Analyze</button>

      {/* REPORT */}
      {result && (
        <>
          <button onClick={exportPDF}>Export PDF</button>

          <div id="report" style={styles.report}>
            <h2>{companyName}</h2>
            <h3>Client: {clientName}</h3>

            {adjustedFindings.map(f => (
              <div key={f.id}>
                <b>{f.issue}</b>
                <p>{f.fix}</p>
                <p style={{color:getSeverityColor(f.severity)}}>{f.severity}</p>
                <p>{f.timelineDays} days</p>

                <input
                  type="number"
                  value={f.adjustedPrice}
                  onChange={e => f.adjustedPrice = Number(e.target.value)}
                />

                <p>${f.adjustedPrice}</p>
              </div>
            ))}

            <h1>Total: ${total}</h1>
          </div>
        </>
      )}
    </div>
  );
}

/* ✅ STYLES */
const styles = {
  page: { padding: 30 },
  report: { background: "white", padding: 20, color: "black" }
};
