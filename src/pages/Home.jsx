export default function Home({ navigate }) {
  return (
    <main className="home-page">
      <section className="home-card">
        <img
          className="home-logo"
          src="https://static.cdninstagram.com/rsrc.php/yY/r/X32GsrNzif6.webp"
          alt="Instagram"
        />
        <h1>Welcome to Instagram</h1>
        <p>See everyday moments from close friends.</p>
        <button type="button" onClick={() => navigate("/login")}>
          Continue to Instagram login
        </button>
      </section>
    </main>
  );
}
