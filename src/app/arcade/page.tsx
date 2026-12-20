import Link from "next/link";
import styles from "./arcade.module.css";

const games = [
  ["01", "NEON STRIKE", "A short-form reflex challenge."],
  ["02", "SORT ARENA", "A quick pattern and sorting challenge."],
  ["03", "NEON RUN", "An original arcade running experience."],
] as const;

export default function ArcadePage() {
  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <Link href="/" className={styles.back}>← Back to MT ARENA</Link>
        <span>MT ARENA / ORIGINAL EXPERIENCES</span>
      </header>
      <section className={styles.hero}>
        <small>MT ARCADE · PREVIEW</small>
        <h1>PLAY THE ORIGINALS.</h1>
        <p>MT Arcade is the home of original mini-game experiences created for the MT ARENA community.</p>
        <span className={styles.notice}>ARCADE PREVIEW · GAMES NOT YET AVAILABLE</span>
      </section>
      <section className={styles.games} aria-label="Planned arcade games">
        {games.map(([number, name, description]) => (
          <article className={styles.game} key={name}>
            <small>{number} / ORIGINAL MT GAME</small>
            <h2>{name}</h2>
            <p>{description}</p>
            <b>COMING SOON</b>
          </article>
        ))}
      </section>
      <footer className={styles.footer}><Link href="/">Return to lobby</Link></footer>
    </main>
  );
}
