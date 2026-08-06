import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import App from "./App";
import { AuthProvider } from "./contexts/AuthContext";
import { DepartmentProvider } from "./contexts/DepartmentContext";
import "./globals.css";

ReactDOM.createRoot(document.getElementById("root")!).render(
  <BrowserRouter useTransitions={false}>
    <AuthProvider>
      <DepartmentProvider>
        <App />
      </DepartmentProvider>
    </AuthProvider>
  </BrowserRouter>
);
