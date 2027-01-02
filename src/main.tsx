import { useState, useEffect, lazy, Suspense } from "react";
import { createRoot } from "react-dom/client";
import {
  BrowserRouter,
  NavLink,
  Route,
  Routes,
  useLocation,
  Navigate,
} from "react-router-dom";
import {
  Swords,
  Search,
  ChartNoAxesColumnIncreasing,
  Puzzle,
  BookOpen,
  Settings,
  Volume2,
  VolumeX,
  Menu,
  X,
  GraduationCap,
  Target,
  ChevronRight,
  Download,
  Upload,
  ChessKnight,
} from "lucide-react";
import "@fontsource-variable/inter";
import "./styles.css";
import { usePrefs, seed, backup, restore } from "./store";
import { Dialog } from "./Board";
import { Play } from "./Play";
const Games = lazy(() => import("./Games"));
const Report = lazy(() => import("./Report"));
const Trainer = lazy(() => import("./Trainer"));
const Lessons = lazy(() => import("./Lessons"));
const pages = [
  { path: "/play", name: "Play", icon: Swords },
  { path: "/analyze", name: "Analyze Games", icon: Search },
  {
    path: "/report",
    name: "Weakness Report",
    icon: ChartNoAxesColumnIncreasing,
  },
  { path: "/puzzles", name: "My Puzzles", icon: Puzzle },
  { path: "/lessons", name: "Lessons", icon: BookOpen },
];
function Preferences({ close }: { close: () => void }) {
  const prefs = usePrefs();
  const [msg, message] = useState("");
  return (
    <Dialog title="Settings" close={close}>
      <label>
        Player name
        <input
          value={prefs.name}
          onChange={(e) => prefs.change({ name: e.target.value })}
        />
      </label>
      <div className="row">
        {(["rating", "target", "minutes"] as const).map((key, i) => (
          <label key={key}>
            {["Rapid rating", "Goal", "Minutes / day"][i]}
            <input
              type="number"
              min={1}
              value={prefs[key] || ""}
              onChange={(e) =>
                prefs.change({ [key]: Math.max(0, Number(e.target.value)) })
              }
            />
          </label>
        ))}
      </div>
      {(["coords", "evalBar", "threats", "warnings"] as const).map((key, i) => (
        <label className="row" key={key}>
          {
            [
              "Board coordinates",
              "Evaluation bar",
              "Coach · Highlight loose pieces",
              "Coach · Warn before blunders",
            ][i]
          }
          <input
            className="push"
            type="checkbox"
            checked={prefs[key]}
            onChange={() => prefs.change({ [key]: !prefs[key] })}
          />
        </label>
      ))}
      <div className="row">
        <button onClick={backup}>
          <Download />
          Backup
        </button>
        <label className="button">
          <Upload />
          Merge backup
          <input
            type="file"
            hidden
            accept=".json"
            onChange={async (e) => {
              if (!e.target.files?.[0]) return;
              try {
                await restore(e.target.files[0]);
                message("Backup merged.");
              } catch {
                message("Unable to load backup.");
              }
            }}
          />
        </label>
      </div>
      {msg && <p>{msg}</p>}
      <button className="primary" onClick={close}>
        Done
      </button>
    </Dialog>
  );
}
function App() {
  const { pathname } = useLocation();
  const page = pages.find((p) => pathname.startsWith(p.path)) ?? pages[0];
  const [menu, open] = useState(false);
  const [settings, show] = useState(false);
  const { name, rating, target, coach, sound, change } = usePrefs();
  useEffect(() => {
    open(false);
    window.scrollTo(0, 0);
  }, [pathname]);
  return (
    <>
      {menu && <div className="overlay" onClick={() => open(false)} />}
      <aside className={menu ? "visible" : ""}>
        <div className="brand row">
          <span>
            <ChessKnight />
          </span>
          Chess Tutor
          <button className="mobile icon push" onClick={() => open(false)}>
            <X />
          </button>
        </div>
        <nav>
          {pages.map(({ path, name, icon: Icon }) => (
            <NavLink key={path} to={path}>
              <Icon />
              {name}
            </NavLink>
          ))}
        </nav>
        <button className="goal" onClick={() => show(true)}>
          <div className="scene">
            <div className="sky" />
            <FlagScene />
          </div>
          <div className="goalBody">
            <div className="row">
              <Target />
              Road to {target}
            </div>
            <div className="track">
              <div
                style={{
                  width: Math.min(100, (100 * rating) / (target || 1)) + "%",
                }}
              />
            </div>
            <div className="row">
              <strong>{rating}</strong>
              <span className="push">{target}</span>
            </div>
          </div>
        </button>
        <button className="profile" onClick={() => show(true)}>
          <span className="portrait">{name[0]?.toUpperCase() || "Y"}</span>
          <div>
            <strong>{name || "You"}</strong>
            <small>Rapid · {rating}</small>
          </div>
          <ChevronRight className="push" />
        </button>
      </aside>
      <main>
        <div
          className={"containerApp " + (page === pages[0] ? "gamePage" : "")}
        >
          <header className="row">
            <button
              className="mobile icon"
              aria-label="Menu"
              onClick={() => open(true)}
            >
              <Menu />
            </button>
            <h1>{page.name}</h1>
            <div className="row push toolbar">
              {page === pages[0] && (
                <>
                  <button
                    aria-label="Coach mode"
                    className="quiet coach"
                    role="switch"
                    aria-checked={coach}
                    onClick={() => change({ coach: !coach })}
                  >
                    <GraduationCap />
                    <span>Coach mode</span>
                    <i />
                  </button>
                  <b />
                </>
              )}
              <button
                className="icon"
                title={sound ? "Mute sound" : "Enable sound"}
                onClick={() => change({ sound: !sound })}
              >
                {sound ? <Volume2 /> : <VolumeX />}
              </button>
              <button
                className="icon"
                title="Settings"
                onClick={() => show(true)}
              >
                <Settings />
              </button>
            </div>
          </header>
          <Suspense fallback={<p>Loading…</p>}>
            <Routes>
              <Route path="/play" element={<Play />} />
              <Route path="/analyze/:id?" element={<Games />} />
              <Route path="/report" element={<Report />} />
              <Route path="/puzzles/:id?" element={<Trainer />} />
              <Route path="/lessons/study/:topic?" element={<Lessons />} />
              <Route path="/lessons/:id?" element={<Lessons />} />
              <Route path="*" element={<Navigate replace to="/play" />} />
            </Routes>
          </Suspense>
        </div>
      </main>
      {settings && <Preferences close={() => show(false)} />}
    </>
  );
}
function FlagScene() {
  return (
    <div className="landscape">
      {["back", "middle", "front"].map((layer) => (
        <i key={layer} className={layer} />
      ))}
      <div className="summit" />
    </div>
  );
}
createRoot(document.getElementById("root")!).render(
  <BrowserRouter>
    <App />
  </BrowserRouter>,
);
seed();
