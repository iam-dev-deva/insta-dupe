import { useEffect, useState } from "react";

async function api(action) {
  const response = await fetch("/api/" + action, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
  });
  const result = await response.json();
  if (!response.ok) throw Error(result.error);
  return result;
}

export default function Admin() {
  const [report, setReport] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      try {
        const account = await api("me");
        if (!account?.admin) {
          setError("Admin access required.");
          return;
        }
        setReport(await api("admin"));
      } catch (e) {
        setError(e.message);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  if (loading) return <main className="admin-page"><p>Loading...</p></main>;

  if (error) {
    return (
      <main className="admin-page">
        <section className="admin-card">
          <h1>Admin access</h1>
          <p role="alert">{error}</p>
          <a className="admin-login-link" href="/login">Go to login</a>
        </section>
      </main>
    );
  }

  const latestLogin = new Map();
  for (const event of report.events) {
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
                  <td>Unavailable</td>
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
