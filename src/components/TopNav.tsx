"use client";

import { useEffect, useState } from "react";
import Image from "next/image";

const navItems = [
  { href: "#galeria", label: "Trabajos" },
  { href: "#servicios", label: "Servicios" },
  { href: "#reservar", label: "Reserva" },
  { href: "#notebook", label: "Notebook" },
  { href: "#ubicacion", label: "Ubicación" },
  { href: "#contacto", label: "Contacto" },
];

export function TopNav() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const className = "menu-open";
    if (open) {
      document.body.classList.add(className);
    } else {
      document.body.classList.remove(className);
    }

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
      }
    }

    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.classList.remove(className);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  function closeMenu() {
    setOpen(false);
  }

  return (
    <>
      <header className="navbar" id="navbar">
        <div className="nav-container">
          <a href="#hero" className="brand-link" aria-label="Volver arriba" onClick={closeMenu}>
            <span className="nav-logo-wrap">
              <Image src="/logo111.png" alt="111 Barbershop" className="nav-logo-img" width={48} height={48} />
            </span>
          </a>

          <nav className="nav-links desktop-only">
            {navItems.map((item) => (
              <a key={item.href} href={item.href} className="nav-item" data-text={item.label}>
                {item.label}
              </a>
            ))}
          </nav>

          <a href="#reservar" className="btn btn-primary nav-cta desktop-only">
            Reservar Cita
          </a>

          <button
            className={open ? "menu-trigger mobile-only active" : "menu-trigger mobile-only"}
            aria-label={open ? "Cerrar Menú" : "Abrir Menú"}
            aria-expanded={open}
            onClick={() => setOpen((value) => !value)}
            type="button"
          >
            <span className="line line-1" />
            <span className="line line-2" />
          </button>
        </div>
      </header>

      <div
        className={open ? "mobile-menu active" : "mobile-menu"}
        hidden={!open}
        aria-hidden={!open}
        onClick={(event) => {
          if (event.target === event.currentTarget) {
            closeMenu();
          }
        }}
      >
        <nav className="mobile-nav-links">
          {navItems.map((item) => (
            <a key={item.href} href={item.href} onClick={closeMenu}>
              {item.label}
            </a>
          ))}
          <a href="#reservar" className="btn btn-primary mt-8" onClick={closeMenu}>
            Reservar Cita
          </a>
        </nav>
      </div>
    </>
  );
}
