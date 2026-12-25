import { createRoot } from "react-dom/client";
import "@fontsource/b612/400.css";
import "@fontsource/b612/400-italic.css";
import "@fontsource/b612/700.css";
import App from "./App.jsx";
import "./style.css";

// La carte dessine ses noms une seule fois : la police doit être prête avant.
await Promise.allSettled(['12px "B612"', 'italic 13px "B612"'].map((font) => document.fonts.load(font)));
createRoot(document.getElementById("root")).render(<App />);
