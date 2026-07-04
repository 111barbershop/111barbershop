"use client";

import { useEffect, useMemo, useState } from "react";
import Image from "next/image";
import { BookingWidget } from "@/components/BookingWidget";
import { TopNav } from "@/components/TopNav";
import type { Service } from "@/lib/types";

const reviews = [
  {
    text: "Increíble experiencia. Llevo 2 años viniendo y siempre salgo perfecto.",
    author: "Marc B. — hace 1 semana",
  },
  {
    text: "El mejor sitio del Eixample. Muy buen trato y resultado top.",
    author: "Adrià F. — hace 2 semanas",
  },
  {
    text: "Reserva en segundos, corte en minutos, resultado de 10.",
    author: "Carlos M. — hace 1 mes",
  },
  {
    text: "Ambiente muy bueno y barberos muy profesionales.",
    author: "David S. — hace 1 mes",
  },
  {
    text: "Mi barbería de referencia en Barcelona desde que los descubrí.",
    author: "Pau L. — hace 2 meses",
  },
  {
    text: "Siempre puntuales, muy atentos y gran nivel técnico.",
    author: "Jordi R. — hace 2 meses",
  },
];

type BootstrapResponse = {
  services: Service[];
};

type InstagramMediaItem = {
  id: string;
  mediaUrl: string;
  permalink: string;
  caption?: string;
};

type InstagramMediaResponse = {
  items: InstagramMediaItem[];
};

type GalleryItem = {
  key: string;
  type: "local" | "instagram";
  src: string;
  alt: string;
  permalink?: string;
};

const LOCAL_GALLERY_IMAGES = ["/gallery.jpg", "/gallery1.jpg", "/gallery2.jpg", "/gallery3.jpg", "/gallery4.jpg", "/gallery5.jpg"] as const;
const GALLERY_MODE = process.env.NEXT_PUBLIC_GALLERY_MODE ?? "mixed";

export default function HomePage() {
  const [services, setServices] = useState<Service[]>([]);
  const [selectedServiceId, setSelectedServiceId] = useState<string>("");
  const [instagramItems, setInstagramItems] = useState<InstagramMediaItem[]>([]);

  useEffect(() => {
    let cancelled = false;

    async function run() {
      try {
        const instagramRequest =
          GALLERY_MODE === "local" ? Promise.resolve<Response | null>(null) : fetch("/api/instagram/media?limit=30", { cache: "no-store" });
        const [bootstrapResponse, instagramResponse] = await Promise.all([
          fetch("/api/bootstrap", { cache: "no-store" }),
          instagramRequest,
        ]);

        if (!bootstrapResponse.ok) {
          return;
        }

        const data = (await bootstrapResponse.json()) as BootstrapResponse;
        if (cancelled) {
          return;
        }

        setServices(data.services);
        setSelectedServiceId((current) => current || data.services[0]?.id || "");

        if (instagramResponse?.ok) {
          const instagramData = (await instagramResponse.json()) as InstagramMediaResponse;
          if (!cancelled) {
            setInstagramItems(instagramData.items ?? []);
          }
        }
      } catch {
        // no-op: booking widget still loads services independently
      }
    }

    void run();

    return () => {
      cancelled = true;
    };
  }, []);

  const selectedService = useMemo(
    () => services.find((service) => service.id === selectedServiceId) ?? null,
    [services, selectedServiceId],
  );
  const galleryItems = useMemo<GalleryItem[]>(() => {
    const localItems: GalleryItem[] = LOCAL_GALLERY_IMAGES.map((src, index) => ({
      key: `local-${src}`,
      type: "local",
      src,
      alt: `Corte 111 ${index + 1}`,
    }));
    const instagramGallery: GalleryItem[] = instagramItems.map((item, index) => ({
      key: `ig-${item.id}`,
      type: "instagram",
      src: item.mediaUrl,
      permalink: item.permalink,
      alt: item.caption?.trim() || `Trabajo en Instagram ${index + 1}`,
    }));

    if (GALLERY_MODE === "instagram") {
      return instagramGallery.length > 0 ? instagramGallery : localItems;
    }
    if (GALLERY_MODE === "local") {
      return localItems;
    }
    return instagramGallery.length > 0 ? [...instagramGallery, ...localItems] : localItems;
  }, [instagramItems]);

  return (
    <>
      <div className="grain-overlay" />
      <TopNav />

      <main>
        <section id="hero" className="hero-section">
          <div className="hero-layout">
            <div className="hero-visual">
              <div className="logo-entry-wrapper">
                <Image src="/logo111.png" alt="111 Barbershop" className="logo-static" fill priority sizes="340px" />
                <div className="logo-ambient-glow" />
              </div>
              <p className="hero-slogan">Precisión que se nota. Estilo que permanece.</p>
            </div>

            <div className="hero-content">
              <p className="subtitle">Eixample, Barcelona. Disponibilidad Inmediata.</p>
              <div className="actions">
                <a href="#reservar" className="btn btn-primary btn-lg">
                  Reservar Cita
                </a>
                <a href="#galeria" className="btn btn-secondary btn-lg">
                  Ver Trabajos
                </a>
              </div>
            </div>
          </div>

          <div className="scroll-indicator">
            <div className="mouse">
              <div className="wheel" />
            </div>
          </div>
        </section>

        <div className="marquee-section">
          <div className="marquee-row reviews-marquee-row">
            <div className="reviews-track">
              {[...reviews, ...reviews].map((review, index) => (
                <article className="review-card" key={`${review.author}-${index}`}>
                  <div className="review-stars">★★★★★</div>
                  <p className="review-text">&quot;{review.text}&quot;</p>
                  <span className="review-author">{review.author}</span>
                </article>
              ))}
            </div>
          </div>
        </div>

        <section id="galeria" className="gallery-section section-padding">
          <div className="container gallery-header-wrap">
            <h2 className="title">Nuestros Trabajos</h2>
          </div>

          <div className="carousel-container">
            <div className="carousel-track">
              {galleryItems.map((item) => (
                <article className="gallery-item" key={item.key}>
                  {item.type === "local" ? (
                    <Image src={item.src} alt={item.alt} className="gallery-photo" fill sizes="350px" />
                  ) : (
                    <a
                      href={item.permalink}
                      target="_blank"
                      rel="noreferrer"
                      className="gallery-instagram-link"
                      aria-label="Abrir publicación de Instagram"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={item.src} alt={item.alt} className="gallery-photo" loading="lazy" />
                      <span className="gallery-instagram-pill">Instagram</span>
                    </a>
                  )}
                </article>
              ))}
            </div>
          </div>
        </section>

        <section id="servicios" className="services-section section-padding">
          <div className="container">
            <div className="section-header">
              <h2 className="title">El Valor de tu Estilo</h2>
              <p className="desc">Selecciona un servicio y se cargará automáticamente en tu reserva.</p>
            </div>

            <div className="services-grid">
              {services.map((service) => {
                const isSelected = service.id === selectedServiceId;
                return (
                  <article
                    key={service.id}
                    className={isSelected ? "service-card selectable selected" : "service-card selectable"}
                    onClick={() => {
                      setSelectedServiceId(service.id);
                      document.getElementById("reservar")?.scrollIntoView({ behavior: "smooth", block: "start" });
                    }}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        setSelectedServiceId(service.id);
                        document.getElementById("reservar")?.scrollIntoView({ behavior: "smooth", block: "start" });
                      }
                    }}
                  >
                    <div className="card-inner">
                      <div className="service-meta">
                        <div className="service-heading">
                          {service.isVip ? <span className="vip-badge">VIP</span> : null}
                          <h3>{service.name}</h3>
                        </div>
                        <span className="price">{service.priceEur}€</span>
                      </div>
                      <p className="service-desc">Duración aproximada: {service.durationMinutes} minutos.</p>
                      <div className="select-indicator">
                        <span className="select-text">{isSelected ? "Seleccionado para reserva" : "Seleccionar"}</span>
                        <span className="check-icon">✓</span>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>

            {selectedService ? (
              <p className="selected-service-banner">
                Servicio activo: <strong>{selectedService.name}</strong>
                {selectedService.isVip ? " · VIP" : ""} ({selectedService.durationMinutes} min)
              </p>
            ) : null}
          </div>
        </section>

        <BookingWidget selectedServiceId={selectedServiceId} onServiceChange={setSelectedServiceId} />

        <section id="notebook" className="notebook-section section-padding">
          <div className="container">
            <div className="section-header">
              <h2 className="title">Notebook</h2>
              <p className="desc">Área privada para que cada barbero registre servicios, pagos y propinas en segundos.</p>
            </div>

            <div className="notebook-landing-grid">
              <article className="notebook-landing-card">
                <h3>Acceso por Barbero</h3>
                <p>Selecciona tu nombre, introduce PIN de 4 dígitos y entra a tu espacio personal del día.</p>
                <a href="/notebook" className="btn btn-primary mt-4">
                  Entrar a Notebook
                </a>
              </article>

              <article className="notebook-landing-card">
                <h3>Qué puedes hacer</h3>
                <ul className="notebook-feature-list">
                  <li>Apuntar servicios realizados con hora exacta.</li>
                  <li>Marcar pago en efectivo o tarjeta.</li>
                  <li>Registrar propinas y notas rápidas.</li>
                  <li>Ver métricas por día, semana y mes.</li>
                </ul>
              </article>
            </div>
          </div>
        </section>

        <section id="ubicacion" className="location-section section-padding">
          <div className="container">
            <div className="location-single-col">
              <div className="location-details">
                <h2 className="title" style={{ marginBottom: "2rem" }}>
                  Dónde Estamos
                </h2>

                <div className="info-item">
                  <h4>Dirección</h4>
                  <a
                    href="https://maps.google.com/?q=111+Barbershop,+Carrer+de+Tamarit+111,+08015+Barcelona"
                    target="_blank"
                    rel="noreferrer"
                    className="address-maps-link"
                  >
                    Carrer de Tamarit, 111
                    <br />
                    Eixample, 08015 Barcelona ↗
                  </a>
                </div>

                <div className="route-box glass-panel mt-8">
                  <h4>¿Cómo llegar?</h4>
                  <a
                    href="https://maps.google.com/?q=111+Barbershop,+Carrer+de+Tamarit+111,+08015+Barcelona"
                    target="_blank"
                    rel="noreferrer"
                    className="btn btn-primary mt-4"
                  >
                    Abrir en Google Maps ↗
                  </a>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section id="contacto" className="contact-section section-padding">
          <div className="container">
            <div className="section-header">
              <h2 className="title">Contacto</h2>
              <p className="desc">La forma más rápida es por WhatsApp, pero aquí tienes todo ordenado.</p>
            </div>
            <div className="contact-layout">
              <article className="contact-card contact-main">
                <h3>Reservas y cambios por WhatsApp</h3>
                <p>Atención rápida para reservar, mover cita o confirmar disponibilidad con tu barbero.</p>
                <a
                  href="https://wa.me/34613451132?text=Hola%20111%20Barbershop,%20quiero%20reservar%20una%20cita."
                  target="_blank"
                  rel="noreferrer"
                  className="btn btn-primary"
                >
                  Abrir WhatsApp
                </a>
                <a href="tel:+34613451132" className="btn btn-secondary mt-4">
                  Llamar ahora
                </a>
              </article>

              <article className="contact-card contact-details">
                <div className="contact-info-item">
                  <h4>Teléfono</h4>
                  <a href="tel:+34613451132" className="contact-link">
                    +34 613 451 132
                  </a>
                </div>
                <div className="contact-info-item">
                  <h4>Email</h4>
                  <a href="mailto:calendariobarbershop111@gmail.com" className="contact-link">
                    calendariobarbershop111@gmail.com
                  </a>
                </div>
                <div className="contact-info-item">
                  <h4>Instagram</h4>
                  <a
                    href="https://www.instagram.com/111.barbershop/"
                    target="_blank"
                    rel="noreferrer"
                    className="contact-link"
                  >
                    @111.barbershop ↗
                  </a>
                </div>
                <div className="contact-info-item">
                  <h4>Dirección</h4>
                  <a
                    href="https://maps.google.com/?q=111+Barbershop,+Carrer+de+Tamarit+111,+08015+Barcelona"
                    target="_blank"
                    rel="noreferrer"
                    className="contact-link"
                  >
                    Carrer de Tamarit, 111, Barcelona ↗
                  </a>
                </div>
              </article>
            </div>
          </div>
        </section>
      </main>

      <footer className="site-footer">
        <div className="container footer-grid">
          <div className="footer-brand">
            <div style={{ marginBottom: "2rem" }}>
              <Image src="/logo111.png" alt="111 Barbershop" width={80} height={80} />
            </div>
            <p>Corte limpio. Estilo preciso. La excelencia de la vieja escuela en la era moderna.</p>
          </div>

          <div className="footer-links">
            <nav>
              <h5>Explorar</h5>
              <a href="#galeria">Trabajos</a>
              <a href="#servicios">Servicios</a>
              <a href="#reservar">Reservar</a>
              <a href="#notebook">Notebook</a>
              <a href="#ubicacion">Ubicación</a>
              <a href="#contacto">Contacto</a>
            </nav>
          </div>

          <div className="footer-social">
            <h5>Conectar</h5>
            <a href="https://www.instagram.com/111.barbershop/" target="_blank" rel="noreferrer">
              111.barbershop ↗
            </a>
            <a href="mailto:calendariobarbershop111@gmail.com" className="mt-4">
              calendariobarbershop111@gmail.com
            </a>
            <a href="tel:+34613451132">+34 613 451 132</a>
          </div>
        </div>
        <div className="container footer-bottom">
          <p>© 2026 111 Barbershop. All rights reserved.</p>
          <div className="legal">
            <a href="#">Privacidad</a>
            <a href="#">Términos</a>
          </div>
        </div>
      </footer>
    </>
  );
}
