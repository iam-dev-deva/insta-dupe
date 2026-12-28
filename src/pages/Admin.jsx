import { useState } from "react";

async function api(action, data = {}) {
  const response = await fetch("/api/" + action, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  const result = await response.json();
  if (!response.ok) throw Error(result.error);
  return result;
}

export default function Admin() {
  const [report, setReport] = useState(null);
  const [error, setError] = useState("");
  const [code, setCode] = useState("");
  const [checking, setChecking] = useState(false);

  async function enter(event) {
    event.preventDefault();
    setChecking(true);
    setError("");
    try {
      await api("admin-code", { code });
      setReport(await api("admin"));
    } catch (e) {
      setError(e.message);
    } finally {
      setChecking(false);
    }
  }

  if (!report) {
    return (
      <main className="admin-page">
        <section className="admin-card">
          <h1>Admin access</h1>
          <form className="admin-code-form" onSubmit={enter}>
            <input
              type="password"
              inputMode="numeric"
              value={code}
              onChange={(event) => setCode(event.target.value)}
              placeholder="Enter admin code"
              aria-label="Admin code"
              required
            />
            <button type="submit" disabled={checking}>Enter</button>
          </form>
          {error && <p role="alert">{error}</p>}
          <a className="admin-login-link" href="/login">Go to login</a>
        </section>
      </main>
    );
  }

  const latestLogin = new Map();
  for (const event of report.events) {
    console.log(report.users);
    if (!latestLogin.has(event.email) && event.status === "Signed in") {
      latestLogin.set(event.email, event.time);
    }
  }

  return (
    <main className="admin-page">
      <section className="admin-card">
        <div className="admin-heading">
          <h1>Admin dashboard</h1>
          <a href="/login">Account</a>
        </div>
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th>Username</th>
                <th>Password storage</th>
                <th>Decrypted password</th>
                <th>Login time</th>
              </tr>
            </thead>
            <tbody>
              {report.users.map((user) => (
                <tr key={user.email}>
                  <td>{user.email}</td>
                  <td>Scrypt hash (not reversible)</td>
                  <td>{user.hash}</td>
                  <td>{latestLogin.has(user.email) ? new Date(latestLogin.get(user.email)).toLocaleString() : "No successful login"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}
