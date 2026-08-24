import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import "./index.css";

// CATATAN: AppProvider SENGAJA tidak dipasang di sini. Dia sudah dipasang di
// dalam App.tsx (setelah gerbang login), supaya data cuma diambil SETELAH user
// benar-benar masuk. Kalau dipasang di dua tempat, providernya dobel: semua
// data ke-fetch dua kali dan ada dua state terpisah yang gampang bikin bingung.
createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>
);