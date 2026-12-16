export type LegalLang = "en" | "es";

export interface LegalSection {
  id: string;
  heading: { en: string; es: string };
  paragraphs: { en: string[]; es: string[] };
}

export interface LegalDoc {
  slug: "privacy" | "terms";
  updated: string;
  title: { en: string; es: string };
  intro: { en: string; es: string };
  sections: LegalSection[];
}

export const LEGAL_CONTACT_EMAIL = "transcendance@gmail.com";
export const LEGAL_TEAM = "Transcendace Team";

export const PRIVACY_DOC: LegalDoc = {
  slug: "privacy",
  updated: "2026-12-16",
  title: { en: "Privacy Policy", es: "Política de privacidad" },
  intro: {
    en: "This Privacy Policy explains what personal data Transcendace Team collects when you use this website, why we collect it, and the rights you have under the General Data Protection Regulation (EU) 2016/679 (GDPR). This is a non-commercial student project: we collect the minimum data needed to run the game, your account, and the community features.",
    es: "Esta Política de privacidad explica qué datos personales recoge Transcendace Team cuando usas esta web, para qué los recoge y qué derechos tienes bajo el Reglamento General de Protección de Datos (UE) 2016/679 (RGPD). Es un proyecto estudiantil sin ánimo de lucro: recogemos los datos mínimos necesarios para el juego, tu cuenta y las funciones comunitarias.",
  },
  sections: [
    {
      id: "controller",
      heading: { en: "1. Data controller", es: "1. Responsable del tratamiento" },
      paragraphs: {
        en: [
          "The data controller is Transcendace Team, contactable at transcendance@gmail.com. There is no designated Data Protection Officer, as this is a small-scale, non-commercial student project.",
          "If you contact us about privacy, please write from the email address linked to your account so we can verify your identity.",
        ],
        es: [
          "El responsable del tratamiento es Transcendace Team, contactable en transcendance@gmail.com. No hay Delegado de Protección de Datos designado, al tratarse de un proyecto estudiantil a pequeña escala y sin ánimo de lucro.",
          "Si nos escribes por privacidad, hazlo desde el correo vinculado a tu cuenta para que podamos verificar tu identidad.",
        ],
      },
    },
    {
      id: "data",
      heading: { en: "2. Data we collect", es: "2. Datos que recogemos" },
      paragraphs: {
        en: [
          "Account data: username, email address, and a hashed password. We never store passwords in plain text. Optional profile data: avatar image and display preferences such as theme.",
          "Gameplay data: match results, scores, tournament participation, achievements, and leaderboard entries linked to your username.",
          "Community data: friend lists, blocked users, and chat messages you send. Messages are stored so they can be delivered and displayed.",
          "Technical data: encrypted session cookie required for authentication, plus minimal server logs (e.g. failed login attempts) used for security and debugging. There is no third-party analytics or advertising tracking.",
        ],
        es: [
          "Datos de cuenta: nombre de usuario, correo electrónico y contraseña cifrada (hash). Nunca guardamos contraseñas en texto plano. Datos de perfil opcionales: avatar y preferencias como el tema visual.",
          "Datos de juego: resultados de partidas, puntuaciones, participación en torneos, logros y entradas en la clasificación vinculados a tu usuario.",
          "Datos comunitarios: lista de amigos, usuarios bloqueados y mensajes de chat que envías. Los mensajes se guardan para poder entregarlos y mostrarlos.",
          "Datos técnicos: cookie de sesión cifrada necesaria para la autenticación, más registros mínimos del servidor (p. ej. intentos de login fallidos) para seguridad y depuración. No hay analítica ni publicidad de terceros.",
        ],
      },
    },
    {
      id: "purposes",
      heading: { en: "3. Purposes and legal bases (GDPR Art. 6)", es: "3. Finalidades y bases jurídicas (art. 6 RGPD)" },
      paragraphs: {
        en: [
          "Performance of a contract (Art. 6(1)(b)): creating and maintaining your account, letting you play, saving progress, and providing chat, friends, and tournaments.",
          "Legitimate interests (Art. 6(1)(f)): keeping the service secure, preventing abuse and cheating, and fixing bugs. We balance this against your rights and collect the minimum necessary.",
          "Consent (Art. 6(1)(a)): optional items such as your avatar or theme preferences. You can change or remove them at any time in settings or your profile.",
          "Legal obligations (Art. 6(1)(c)): retaining certain logs where required for security or to respond to lawful requests.",
        ],
        es: [
          "Ejecución de un contrato (art. 6.1.b): crear y mantener tu cuenta, permitirte jugar, guardar tu progreso y ofrecer chat, amigos y torneos.",
          "Interés legítimo (art. 6.1.f): mantener el servicio seguro, prevenir abusos y trampas, y corregir errores. Ponderamos esto frente a tus derechos y recogemos lo mínimo necesario.",
          "Consentimiento (art. 6.1.a): elementos opcionales como tu avatar o preferencias de tema. Puedes cambiarlos o eliminarlos cuando quieras en ajustes o tu perfil.",
          "Obligaciones legales (art. 6.1.c): conservar ciertos registros cuando sea necesario por seguridad o para responder a requerimientos legales.",
        ],
      },
    },
    {
      id: "cookies",
      heading: { en: "4. Cookies", es: "4. Cookies" },
      paragraphs: {
        en: [
          "We use strictly necessary cookies only: an encrypted session cookie that keeps you logged in, a local preference for theme and display settings, and, if you play as a guest, the scores of your guest runs, kept in that browser tab only until you close it. These are required for the site to work and do not require consent under EU rules.",
          "We do not use advertising, cross-site tracking, or third-party analytics cookies. If that ever changes, we will ask for your consent first.",
        ],
        es: [
          "Solo usamos cookies estrictamente necesarias: una cookie de sesión cifrada que mantiene tu sesión iniciada, una preferencia local de tema y visualización y, si juegas como invitado, las puntuaciones de tus partidas de invitado, guardadas solo en esa pestaña del navegador hasta que la cierras. Son imprescindibles para que la web funcione y no requieren consentimiento según la normativa europea.",
          "No usamos cookies de publicidad, seguimiento entre sitios ni analítica de terceros. Si eso cambiara algún día, te pediríamos consentimiento antes.",
        ],
      },
    },
    {
      id: "retention",
      heading: { en: "5. Data retention", es: "5. Conservación de los datos" },
      paragraphs: {
        en: [
          "We keep your data only for as long as your account exists and the service needs it. If you delete your account, we delete or anonymize your profile, friends, and settings within 30 days.",
          "Chat messages linked to deleted accounts are anonymized so conversation threads stay readable without identifying you. Security logs are kept for a maximum of 12 months and then deleted.",
        ],
        es: [
          "Conservamos tus datos solo mientras exista tu cuenta y el servicio los necesite. Si eliminas tu cuenta, borramos o anonimizamos tu perfil, amigos y ajustes en un plazo de 30 días.",
          "Los mensajes de chat de cuentas eliminadas se anonimizan para que las conversaciones sigan legibles sin identificarte. Los registros de seguridad se conservan un máximo de 12 meses y luego se eliminan.",
        ],
      },
    },
    {
      id: "sharing",
      heading: { en: "6. Sharing and processors", es: "6. Cesiones y encargados" },
      paragraphs: {
        en: [
          "We do not sell your data and we do not share it with advertisers. Your username, avatar, scores, and achievements are visible to other players because that is the purpose of leaderboards and tournaments. The leaderboard (username, avatar, level, and scores) can also be seen by guests who play without an account.",
          "The backend API and chat WebSocket run on our hosting infrastructure (configured via the deployment environment). Hosting providers process data on our behalf under Art. 28 GDPR and only to operate the service.",
        ],
        es: [
          "No vendemos tus datos ni los compartimos con anunciantes. Tu usuario, avatar, puntuaciones y logros son visibles para otros jugadores porque esa es la finalidad de las clasificaciones y torneos. La clasificación (usuario, avatar, nivel y puntuaciones) también la pueden ver los invitados que juegan sin cuenta.",
          "La API del backend y el WebSocket del chat corren en nuestra infraestructura de alojamiento (según el entorno de despliegue). Los proveedores de hosting tratan datos por nuestra cuenta bajo el art. 28 RGPD y solo para operar el servicio.",
        ],
      },
    },
    {
      id: "security",
      heading: { en: "7. Security", es: "7. Seguridad" },
      paragraphs: {
        en: [
          "Passwords are stored as salted hashes, session tokens live in encrypted HTTP-only cookies, and access tokens never leave the server except for the short-lived chat WebSocket token.",
          "No system is perfectly secure. If we detect a breach affecting your data, we will inform you and the competent authority as required by Articles 33 and 34 GDPR.",
        ],
        es: [
          "Las contraseñas se guardan como hashes con sal, los tokens de sesión viven en cookies cifradas HTTP-only, y los tokens de acceso nunca salen del servidor salvo el token efímero del WebSocket de chat.",
          "Ningún sistema es perfectamente seguro. Si detectamos una brecha que afecte a tus datos, te avisaremos a ti y a la autoridad competente según los artículos 33 y 34 del RGPD.",
        ],
      },
    },
    {
      id: "rights",
      heading: { en: "8. Your rights", es: "8. Tus derechos" },
      paragraphs: {
        en: [
          "Under Articles 15–22 GDPR you have the right of access, rectification, erasure, restriction, portability, and objection, plus the right not to be subject to solely automated decisions.",
          "To exercise them, write to transcendance@gmail.com. We reply within one month. If you are in Spain, you can also complain to the Agencia Española de Protección de Datos (AEPD, www.aepd.es). Users in other EU countries can contact their national authority.",
        ],
        es: [
          "Según los artículos 15 a 22 del RGPD tienes derecho de acceso, rectificación, supresión, limitación, portabilidad y oposición, además del derecho a no ser objeto de decisiones únicamente automatizadas.",
          "Para ejercerlos, escribe a transcendance@gmail.com. Respondemos en un mes. Si estás en España, también puedes reclamar ante la Agencia Española de Protección de Datos (AEPD, www.aepd.es). En otros países de la UE, ante tu autoridad nacional.",
        ],
      },
    },
    {
      id: "minors",
      heading: { en: "9. Minors", es: "9. Menores" },
      paragraphs: {
        en: [
          "This service is not directed at children under 16. If you are under 16, you may only use it with verifiable parental consent. If we learn that a minor's data was collected without consent, we delete it promptly.",
        ],
        es: [
          "Este servicio no está dirigido a menores de 16 años. Si tienes menos de 16, solo puedes usarlo con consentimiento parental verificable. Si sabemos que se recogieron datos de un menor sin consentimiento, los eliminamos de inmediato.",
        ],
      },
    },
    {
      id: "changes",
      heading: { en: "10. Changes and contact", es: "10. Cambios y contacto" },
      paragraphs: {
        en: [
          "We may update this policy when the service changes. The date at the top always shows the current version, and material changes will be announced in the app.",
          "Questions: Transcendace Team, transcendance@gmail.com.",
        ],
        es: [
          "Podemos actualizar esta política cuando cambie el servicio. La fecha de arriba muestra siempre la versión vigente, y los cambios relevantes se anunciarán en la app.",
          "Preguntas: Transcendace Team, transcendance@gmail.com.",
        ],
      },
    },
  ],
};

export const TERMS_DOC: LegalDoc = {
  slug: "terms",
  updated: "2026-12-01",
  title: { en: "Terms of Service", es: "Términos del servicio" },
  intro: {
    en: "These Terms govern your use of this website, a non-commercial student project maintained by Transcendace Team. By creating an account or playing as a guest, you agree to them.",
    es: "Estos Términos regulan tu uso de esta web, un proyecto estudiantil sin ánimo de lucro mantenido por Transcendace Team. Al crear una cuenta o jugar como invitado, los aceptas.",
  },
  sections: [
    {
      id: "service",
      heading: { en: "1. The service", es: "1. El servicio" },
      paragraphs: {
        en: [
          "We provide an arcade game with accounts, leaderboards, tournaments, achievements, friends, and chat. It is a learning project provided free of charge and without any guarantee of availability or fitness for a particular purpose.",
        ],
        es: [
          "Ofrecemos un juego arcade con cuentas, clasificaciones, torneos, logros, amigos y chat. Es un proyecto de aprendizaje, gratuito y sin garantía de disponibilidad ni de adecuación a un fin concreto.",
        ],
      },
    },
    {
      id: "account",
      heading: { en: "2. Account and eligibility", es: "2. Cuenta y elegibilidad" },
      paragraphs: {
        en: [
          "You must be at least 16 years old, or have verifiable parental consent. One account per person. You are responsible for keeping your credentials secret and for everything done under your account.",
          "Usernames, avatars, and profile content must not impersonate others or infringe third-party rights. We may rename or remove content that does.",
        ],
        es: [
          "Debes tener al menos 16 años o contar con consentimiento parental verificable. Una cuenta por persona. Eres responsable de guardar tus credenciales y de todo lo que se haga con tu cuenta.",
          "Nombres, avatares y contenido del perfil no deben suplantar a otros ni vulnerar derechos de terceros. Podemos renombrar o eliminar contenido que lo haga.",
        ],
      },
    },
    {
      id: "use",
      heading: { en: "3. Acceptable use", es: "3. Uso aceptable" },
      paragraphs: {
        en: [
          "Play fair: no cheating, exploiting bugs, automating play, or interfering with other players, matches, or tournaments.",
          "Be respectful in chat and community features: no harassment, hate speech, spam, sexual content involving minors, or unlawful content of any kind.",
          "Do not attempt to breach security, probe other accounts, overload the servers, or reverse-engineer access tokens or session mechanisms.",
        ],
        es: [
          "Juega limpio: nada de trampas, explotar errores, automatizar partidas ni interferir con otros jugadores, partidas o torneos.",
          "Sé respetuoso en el chat y funciones comunitarias: nada de acoso, odio, spam, contenido sexual con menores ni contenido ilícito de ningún tipo.",
          "No intentes vulnerar la seguridad, husmear en otras cuentas, sobrecargar los servidores ni aplicar ingeniería inversa a tokens o sesiones.",
        ],
      },
    },
    {
      id: "content",
      heading: { en: "4. Your content", es: "4. Tu contenido" },
      paragraphs: {
        en: [
          "You keep ownership of what you post (messages, avatars, usernames), and you grant us a non-exclusive, worldwide, royalty-free licence to store and display it as needed to operate the service.",
          "You warrant that your content is lawful and does not infringe third-party rights. We may remove content that breaches these Terms or the law.",
        ],
        es: [
          "Sigues siendo titular de lo que publicas (mensajes, avatares, nombres), y nos concedes una licencia no exclusiva, mundial y gratuita para almacenarlo y mostrarlo según lo necesite el servicio.",
          "Garantizas que tu contenido es lícito y no vulnera derechos de terceros. Podemos eliminar contenido que incumpla estos Términos o la ley.",
        ],
      },
    },
    {
      id: "availability",
      heading: { en: "5. Availability", es: "5. Disponibilidad" },
      paragraphs: {
        en: [
          "The service may be interrupted for maintenance, hosting limits (including free-tier sleep), or development. Scores, messages, or accounts are provided as-is and may be reset during development without notice.",
          "Guest play requires no account but offers no persistence guarantees: progress may be lost when the session ends.",
        ],
        es: [
          "El servicio puede interrumpirse por mantenimiento, límites del alojamiento (incluida la suspensión del plan gratuito) o desarrollo. Puntuaciones, mensajes o cuentas se ofrecen tal cual y pueden reiniciarse durante el desarrollo sin aviso.",
          "Jugar como invitado no requiere cuenta pero no garantiza persistencia: el progreso puede perderse al terminar la sesión.",
        ],
      },
    },
    {
      id: "suspension",
      heading: { en: "6. Suspension and termination", es: "6. Suspensión y terminación" },
      paragraphs: {
        en: [
          "We may warn, mute, suspend, or delete accounts that breach these Terms, cheat, or harm other users. Where reasonable we will explain the reason.",
          "You may stop using the service at any time and request deletion of your account by writing to transcendance@gmail.com. Deletion follows the retention rules in our Privacy Policy.",
        ],
        es: [
          "Podemos advertir, silenciar, suspender o eliminar cuentas que incumplan estos Términos, hagan trampas o perjudiquen a otros. Cuando sea razonable explicaremos el motivo.",
          "Puedes dejar de usar el servicio cuando quieras y pedir la eliminación de tu cuenta escribiendo a transcendance@gmail.com. La eliminación sigue las reglas de conservación de la Política de privacidad.",
        ],
      },
    },
    {
      id: "liability",
      heading: { en: "7. Disclaimer and liability", es: "7. Exención y responsabilidad" },
      paragraphs: {
        en: [
          "To the maximum extent permitted by law, the service is provided “as is”, without warranties of any kind. Nothing here limits liability that cannot be limited under applicable consumer law.",
          "Our liability for any claim arising from the use of this free student project is limited to the amounts you paid to use it — that is, zero — except where the law provides otherwise.",
        ],
        es: [
          "En la máxima medida permitida por la ley, el servicio se presta «tal cual», sin garantías de ningún tipo. Nada de lo aquí dispuesto limita la responsabilidad que no pueda limitarse según la ley de consumo aplicable.",
          "Nuestra responsabilidad por cualquier reclamación derivada del uso de este proyecto estudiantil gratuito se limita a lo que hayas pagado por usarlo —es decir, cero— salvo que la ley disponga otra cosa.",
        ],
      },
    },
    {
      id: "changes",
      heading: { en: "8. Changes to these Terms", es: "8. Cambios de estos Términos" },
      paragraphs: {
        en: [
          "We may update these Terms as the project evolves. The date at the top shows the current version. Material changes will be announced in the app; continued use after they take effect means you accept them.",
        ],
        es: [
          "Podemos actualizar estos Términos a medida que evolucione el proyecto. La fecha de arriba muestra la versión vigente. Los cambios relevantes se anunciarán en la app; seguir usando el servicio tras su entrada en vigor implica aceptarlos.",
        ],
      },
    },
    {
      id: "contact",
      heading: { en: "9. Contact and applicable law", es: "9. Contacto y ley aplicable" },
      paragraphs: {
        en: [
          "Contact: Transcendace Team, transcendance@gmail.com. These Terms are governed by Spanish law. EU consumers keep the mandatory protection of their country of residence.",
        ],
        es: [
          "Contacto: Transcendace Team, transcendance@gmail.com. Estos Términos se rigen por la ley española. Los consumidores de la UE conservan la protección imperativa de su país de residencia.",
        ],
      },
    },
  ],
};
