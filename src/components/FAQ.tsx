'use client';

import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import ContactForm from '@/components/ContactForm';

interface FAQItem {
  readonly question: string;
  readonly answer: string;
}

export default function FAQ() {
  const [openItems, setOpenItems] = useState<Set<number>>(new Set([0]));
  const [isContactFormOpen, setIsContactFormOpen] = useState(false);

  const faqData: readonly FAQItem[] = [
    {
      question: "¿Qué es BESHY Whisper?",
      answer: "BESHY es una aplicación de journaling diario que te ayuda a reflexionar sobre tu día a través de prompts inteligentes que cambian según la hora. Es tu espacio personal para expresar pensamientos, emociones y experiencias."
    },
    {
      question: "¿Cómo funciona el modo día/noche?",
      answer: "La aplicación detecta automáticamente la hora del día y cambia su interfaz visual y los prompts que te ofrece. Durante el día (6:00 AM - 6:00 PM) tendrás preguntas más energéticas, mientras que por la noche serán más reflexivas."
    },
    {
      question: "¿Puedo usar BESHY sin crear cuenta?",
      answer: "Sí. Ofrecemos un modo invitado que te permite probar la aplicación sin registro. Podrás crear un susurro y ver cómo funciona, aunque algunas funciones como guardar historial o recibir notificaciones requieren una cuenta."
    },
    {
      question: "¿Cuántos susurros puedo crear por día?",
      answer: "Puedes crear un susurro diurno (entre 6:00 AM y 6:00 PM) y un susurro nocturno (entre 6:00 PM y 6:00 AM). Esto te ayuda a mantener un ritmo saludable de reflexión."
    },
    {
      question: "¿Puedo exportar mis susurros?",
      answer: "Sí. Puedes exportar tus susurros como imágenes personalizables para compartir en redes sociales o guardar en tu dispositivo. También puedes mantener algunos pensamientos privados si lo prefieres."
    },
    {
      question: "¿Es seguro compartir mis pensamientos?",
      answer: "Tu privacidad es nuestra prioridad. Puedes elegir qué susurros hacer públicos y cuáles mantener privados. Solo los usuarios registrados pueden interactuar con tus publicaciones públicas."
    },
    {
      question: "¿Cómo funciona la comunidad?",
      answer: "La comunidad de BESHY te permite conectar con otros usuarios a través de likes y comentarios. Puedes descubrir cómo otros ven el mundo y construir conexiones significativas basadas en la reflexión personal."
    },
    {
      question: "¿BESHY es gratuito?",
      answer: "El journaling, la comunidad y tu racha son gratis para siempre. Ofrecemos planes de pago opcionales (con 14 días de prueba gratis) para quien quiera hábitos ilimitados, analítica completa o crear iniciativas — puedes ver el detalle en la página de precios."
    }
  ];

  const toggleItem = (index: number): void => {
    const newOpenItems = new Set(openItems);
    if (newOpenItems.has(index)) {
      newOpenItems.delete(index);
    } else {
      newOpenItems.add(index);
    }
    setOpenItems(newOpenItems);
  };

  return (
    <>
      <div className="mx-auto max-w-[65ch] px-6">
        <h2 className="text-heading font-semibold tracking-tight">Preguntas frecuentes</h2>
        <p className="mt-2 font-reading text-ink/70">Resolvemos tus dudas sobre BESHY.</p>

        <ul className="mt-8 border-t border-ink/10">
          {faqData.map((item, index) => {
            const isOpen = openItems.has(index);
            return (
              <li key={item.question} className="border-b border-ink/10">
                <h3>
                  <button
                    type="button"
                    onClick={() => toggleItem(index)}
                    aria-expanded={isOpen}
                    className="flex w-full items-center justify-between gap-4 py-4 text-left font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/40"
                  >
                    {item.question}
                    <ChevronDown
                      size={18}
                      strokeWidth={1.5}
                      aria-hidden="true"
                      className={`shrink-0 transition-transform duration-150 ${isOpen ? 'rotate-180' : ''}`}
                    />
                  </button>
                </h3>
                {isOpen && <p className="pb-4 text-ink/70">{item.answer}</p>}
              </li>
            );
          })}
        </ul>

        <div className="mt-10">
          <h3 className="font-semibold">¿No encuentras tu respuesta?</h3>
          <p className="mt-1 text-ink/70">
            Nuestro equipo está aquí para ayudarte con cualquier pregunta adicional.
          </p>
          <button
            type="button"
            onClick={() => setIsContactFormOpen(true)}
            className="mt-4 rounded-full border border-ink px-5 py-2 text-meta font-medium transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/40 active:opacity-60"
          >
            Contactar soporte
          </button>
        </div>
      </div>

      <ContactForm isOpen={isContactFormOpen} onClose={() => setIsContactFormOpen(false)} />
    </>
  );
}
