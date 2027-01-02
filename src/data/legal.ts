export type LegalLang = "en" | "es" | "fr";

export interface LegalSection {
  id: string;
  heading: { en: string; es: string; fr: string };
  paragraphs: { en: string[]; es: string[]; fr: string[] };
}

export interface LegalDoc {
  slug: "privacy" | "terms";
  updated: string;
  title: { en: string; es: string; fr: string };
  intro: { en: string; es: string; fr: string };
  sections: LegalSection[];
}

export const LEGAL_CONTACT_EMAIL = "transcendance@gmail.com";
export const LEGAL_TEAM = "Transcendace Team";

export const PRIVACY_DOC: LegalDoc = {
  slug: "privacy",
  updated: "2026-12-16",
  title: { en: "Privacy Policy", es: "Política de privacidad", fr: "Politique de confidentialité" },
  intro: {
    en: "This Privacy Policy explains what personal data Transcendace Team collects when you use this website, why we collect it, and the rights you have under the General Data Protection Regulation (EU) 2016/679 (GDPR). This is a non-commercial student project: we collect the minimum data needed to run the game, your account, and the community features.",
    es: "Esta Política de privacidad explica qué datos personales recoge Transcendace Team cuando usas esta web, para qué los recoge y qué derechos tienes bajo el Reglamento General de Protección de Datos (UE) 2016/679 (RGPD). Es un proyecto estudiantil sin ánimo de lucro: recogemos los datos mínimos necesarios para el juego, tu cuenta y las funciones comunitarias.",
    fr: "La présente Politique de confidentialité explique quelles données personnelles Transcendace Team collecte lorsque vous utilisez ce site web, pourquoi nous les collectons et les droits dont vous disposez au titre du Règlement général sur la protection des données (UE) 2016/679 (RGPD). Il s'agit d'un projet étudiant sans but lucratif : nous collectons le minimum de données nécessaire au jeu, à votre compte et aux fonctionnalités communautaires.",
  },
  sections: [
    {
      id: "controller",
      heading: { en: "1. Data controller", es: "1. Responsable del tratamiento", fr: "1. Responsable du traitement" },
      paragraphs: {
        en: [
          "The data controller is Transcendace Team, contactable at transcendance@gmail.com. There is no designated Data Protection Officer, as this is a small-scale, non-commercial student project.",
          "If you contact us about privacy, please write from the email address linked to your account so we can verify your identity.",
        ],
        es: [
          "El responsable del tratamiento es Transcendace Team, contactable en transcendance@gmail.com. No hay Delegado de Protección de Datos designado, al tratarse de un proyecto estudiantil a pequeña escala y sin ánimo de lucro.",
          "Si nos escribes por privacidad, hazlo desde el correo vinculado a tu cuenta para que podamos verificar tu identidad.",
        ],
        fr: [
          "Le responsable du traitement est Transcendace Team, joignable à transcendance@gmail.com. Aucun délégué à la protection des données n'a été désigné, car il s'agit d'un petit projet étudiant sans but lucratif.",
          "Si vous nous contactez au sujet de la vie privée, écrivez depuis l'adresse e-mail liée à votre compte afin que nous puissions vérifier votre identité.",
        ],
      },
    },
    {
      id: "data",
      heading: { en: "2. Data we collect", es: "2. Datos que recogemos", fr: "2. Données que nous collectons" },
      paragraphs: {
        en: [
          "Account data: username, email address, and a hashed password. We never store passwords in plain text. Optional profile data: avatar image and display preferences such as theme.",
          "Gameplay data: match results, scores, tournament participation, achievements, and leaderboard entries linked to your username.",
          "Community data: friend lists, blocked users, and chat messages you send. Messages are stored so they can be delivered and displayed.",
          "Technical data: encrypted session cookie required for authentication, plus minimal server logs (e.g. failed login attempts) used for security and debugging. Aggregate, cookieless web analytics (Vercel Analytics) counts page views and visitors; it sets no cookies, collects no personal data, and involves no advertising or cross-site tracking.",
        ],
        es: [
          "Datos de cuenta: nombre de usuario, correo electrónico y contraseña cifrada (hash). Nunca guardamos contraseñas en texto plano. Datos de perfil opcionales: avatar y preferencias como el tema visual.",
          "Datos de juego: resultados de partidas, puntuaciones, participación en torneos, logros y entradas en la clasificación vinculados a tu usuario.",
          "Datos comunitarios: lista de amigos, usuarios bloqueados y mensajes de chat que envías. Los mensajes se guardan para poder entregarlos y mostrarlos.",
          "Datos técnicos: cookie de sesión cifrada necesaria para la autenticación, más registros mínimos del servidor (p. ej. intentos de login fallidos) para seguridad y depuración. La analítica web agregada y sin cookies (Vercel Analytics) cuenta visitas y páginas vistas; no instala cookies, no recoge datos personales y no implica publicidad ni seguimiento entre sitios.",
        ],
        fr: [
          "Données de compte : nom d'utilisateur, adresse e-mail et mot de passe haché. Nous ne conservons jamais les mots de passe en texte clair. Données de profil facultatives : image d'avatar et préférences d'affichage telles que le thème.",
          "Données de jeu : résultats des parties, scores, participation aux tournois, succès et entrées du classement liées à votre nom d'utilisateur.",
          "Données communautaires : listes d'amis, utilisateurs bloqués et messages de chat que vous envoyez. Les messages sont conservés afin de pouvoir les livrer et les afficher.",
          "Données techniques : cookie de session chiffrée requise pour l'authentification, plus des journaux serveur minimaux (par ex. les tentatives de connexion échouées) utilisés pour la sécurité et le débogage. L'analyse web agrégée et sans cookies (Vercel Analytics) comptabilise les visites et les pages vues ; elle n'installe aucun cookie, ne collecte aucune donnée personnelle et n'implique ni publicité ni suivi inter-sites.",
        ],
      },
    },
    {
      id: "purposes",
      heading: { en: "3. Purposes and legal bases (GDPR Art. 6)", es: "3. Finalidades y bases jurídicas (art. 6 RGPD)", fr: "3. Finalités et bases juridiques (art. 6 RGPD)" },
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
        fr: [
          "Exécution d'un contrat (art. 6(1)(b)) : créer et maintenir votre compte, vous permettre de jouer, enregistrer votre progression et fournir le chat, les amis et les tournois.",
          "Intérêts légitimes (art. 6(1)(f)) : maintenir le service sûr, prévenir les abus et la triche, et corriger les bogues. Nous mettons cela en balance avec vos droits et collectons le minimum nécessaire.",
          "Consentement (art. 6(1)(a)) : éléments facultatifs tels que votre avatar ou vos préférences de thème. Vous pouvez les modifier ou les retirer à tout moment dans les réglages ou votre profil.",
          "Obligations légales (art. 6(1)(c)) : conserver certains journaux lorsque c'est requis pour la sécurité ou pour répondre à des demandes légales.",
        ],
      },
    },
    {
      id: "cookies",
      heading: { en: "4. Cookies", es: "4. Cookies", fr: "4. Cookies" },
      paragraphs: {
        en: [
          "We use strictly necessary cookies only: an encrypted session cookie that keeps you logged in, a local preference for theme and display settings, and, if you play as a guest, the scores of your guest runs, kept in that browser tab only until you close it. These are required for the site to work and do not require consent under EU rules.",
          "We do not use advertising or cross-site tracking cookies. Our only analytics is Vercel Analytics, which is cookieless: it counts aggregate page views without cookies or personal identifiers, so no analytics consent banner is required.",
        ],
        es: [
          "Solo usamos cookies estrictamente necesarias: una cookie de sesión cifrada que mantiene tu sesión iniciada, una preferencia local de tema y visualización y, si juegas como invitado, las puntuaciones de tus partidas de invitado, guardadas solo en esa pestaña del navegador hasta que la cierras. Son imprescindibles para que la web funcione y no requieren consentimiento según la normativa europea.",
          "No usamos cookies de publicidad ni de seguimiento entre sitios. Nuestra única analítica es Vercel Analytics, sin cookies: cuenta las páginas vistas de forma agregada, sin cookies ni identificadores personales, por lo que no requiere banner de consentimiento.",
        ],
        fr: [
          "Nous utilisons uniquement des cookies strictement nécessaires : un cookie de session chiffré qui vous maintient connecté, une préférence locale pour le thème et l'affichage et, si vous jouez en invité, les scores de vos parties invité, conservés dans cet onglet du navigateur uniquement jusqu'à sa fermeture. Ils sont requis pour le fonctionnement du site et ne nécessitent pas de consentement selon les règles européennes.",
          "Nous n'utilisons aucun cookie publicitaire ni de suivi inter-sites. Notre seule analyse est Vercel Analytics, sans cookies : elle comptabilise les pages vues de manière agrégée, sans cookies ni identifiants personnels, et ne requiert donc pas de bandeau de consentement.",
        ],
      },
    },
    {
      id: "retention",
      heading: { en: "5. Data retention", es: "5. Conservación de los datos", fr: "5. Conservation des données" },
      paragraphs: {
        en: [
          "We keep your data only for as long as your account exists and the service needs it. If you delete your account, we delete or anonymize your profile, friends, and settings within 30 days.",
          "Chat messages linked to deleted accounts are anonymized so conversation threads stay readable without identifying you. Security logs are kept for a maximum of 12 months and then deleted.",
        ],
        es: [
          "Conservamos tus datos solo mientras exista tu cuenta y el servicio los necesite. Si eliminas tu cuenta, borramos o anonimizamos tu perfil, amigos y ajustes en un plazo de 30 días.",
          "Los mensajes de chat de cuentas eliminadas se anonimizan para que las conversaciones sigan legibles sin identificarte. Los registros de seguridad se conservan un máximo de 12 meses y luego se eliminan.",
        ],
        fr: [
          "Nous conservons vos données uniquement le temps que votre compte existe et que le service en a besoin. Si vous supprimez votre compte, nous supprimons ou anonymisons votre profil, vos amis et vos réglages sous 30 jours.",
          "Les messages de chat liés à des comptes supprimés sont anonymisés afin que les conversations restent lisibles sans vous identifier. Les journaux de sécurité sont conservés au maximum 12 mois puis supprimés.",
        ],
      },
    },
    {
      id: "sharing",
      heading: { en: "6. Sharing and processors", es: "6. Cesiones y encargados", fr: "6. Partages et sous-traitants" },
      paragraphs: {
        en: [
          "We do not sell your data and we do not share it with advertisers. Your username, avatar, scores, and achievements are visible to other players because that is the purpose of leaderboards and tournaments. The leaderboard (username, avatar, level, and scores) can also be seen by guests who play without an account.",
          "The backend API and chat WebSocket run on our hosting infrastructure (configured via the deployment environment). Hosting providers process data on our behalf under Art. 28 GDPR and only to operate the service.",
        ],
        es: [
          "No vendemos tus datos ni los compartimos con anunciantes. Tu usuario, avatar, puntuaciones y logros son visibles para otros jugadores porque esa es la finalidad de las clasificaciones y torneos. La clasificación (usuario, avatar, nivel y puntuaciones) también la pueden ver los invitados que juegan sin cuenta.",
          "La API del backend y el WebSocket del chat corren en nuestra infraestructura de alojamiento (según el entorno de despliegue). Los proveedores de hosting tratan datos por nuestra cuenta bajo el art. 28 RGPD y solo para operar el servicio.",
        ],
        fr: [
          "Nous ne vendons pas vos données et ne les partageons pas avec des annonceurs. Votre nom d'utilisateur, votre avatar, vos scores et vos succès sont visibles par les autres joueurs car c'est l'objectif des classements et des tournois. Le classement (nom d'utilisateur, avatar, niveau et scores) peut aussi être vu par les invités qui jouent sans compte.",
          "L'API backend et le WebSocket de chat fonctionnent sur notre infrastructure d'hébergement (configurée via l'environnement de déploiement). Les hébergeurs traitent les données pour notre compte au titre de l'art. 28 RGPD et uniquement pour exploiter le service.",
        ],
      },
    },
    {
      id: "security",
      heading: { en: "7. Security", es: "7. Seguridad", fr: "7. Sécurité" },
      paragraphs: {
        en: [
          "Passwords are stored as salted hashes, session tokens live in encrypted HTTP-only cookies, and access tokens never leave the server except for the short-lived chat WebSocket token.",
          "No system is perfectly secure. If we detect a breach affecting your data, we will inform you and the competent authority as required by Articles 33 and 34 GDPR.",
        ],
        es: [
          "Las contraseñas se guardan como hashes con sal, los tokens de sesión viven en cookies cifradas HTTP-only, y los tokens de acceso nunca salen del servidor salvo el token efímero del WebSocket de chat.",
          "Ningún sistema es perfectamente seguro. Si detectamos una brecha que afecte a tus datos, te avisaremos a ti y a la autoridad competente según los artículos 33 y 34 del RGPD.",
        ],
        fr: [
          "Les mots de passe sont stockés sous forme de hachages salés, les jetons de session vivent dans des cookies chiffrées HTTP-only, et les jetons d'accès ne quittent jamais le serveur excepté le jeton éphémère du WebSocket de chat.",
          "Aucun système n'est parfaitement sûr. Si nous détectons une violation affectant vos données, nous vous en informerons ainsi que l'autorité compétente, conformément aux articles 33 et 34 du RGPD.",
        ],
      },
    },
    {
      id: "rights",
      heading: { en: "8. Your rights", es: "8. Tus derechos", fr: "8. Vos droits" },
      paragraphs: {
        en: [
          "Under Articles 15–22 GDPR you have the right of access, rectification, erasure, restriction, portability, and objection, plus the right not to be subject to solely automated decisions.",
          "To exercise them, write to transcendance@gmail.com. We reply within one month. If you are in Spain, you can also complain to the Agencia Española de Protección de Datos (AEPD, www.aepd.es). Users in other EU countries can contact their national authority.",
        ],
        es: [
          "Según los artículos 15 a 22 del RGPD tienes derecho de acceso, rectificación, supresión, limitación, portabilidad y oposición, además del derecho a no ser objeto de decisiones únicamente automatizadas.",
          "Para ejercerlos, escribe a transcendance@gmail.com. Respondemos en un mes. Si estás en España, también puedes reclamar ante la Agencia Española de Protección de Datos (AEPD, www.aepd.es). En otros países de la UE, ante tu autoridad nacional.",
        ],
        fr: [
          "En vertu des articles 15 à 22 du RGPD, vous disposez des droits d'accès, de rectification, d'effacement, de limitation, de portabilité et d'opposition, ainsi que du droit de ne pas faire l'objet d'une décision exclusivement automatisée.",
          "Pour les exercer, écrivez à transcendance@gmail.com. Nous répondons sous un mois. Si vous êtes en Espagne, vous pouvez aussi saisir l'Agencia Española de Protección de Datos (AEPD, www.aepd.es). Les utilisateurs d'autres pays de l'UE peuvent contacter leur autorité nationale.",
        ],
      },
    },
    {
      id: "minors",
      heading: { en: "9. Minors", es: "9. Menores", fr: "9. Mineurs" },
      paragraphs: {
        en: [
          "This service is not directed at children under 16. If you are under 16, you may only use it with verifiable parental consent. If we learn that a minor's data was collected without consent, we delete it promptly.",
        ],
        es: [
          "Este servicio no está dirigido a menores de 16 años. Si tienes menos de 16, solo puedes usarlo con consentimiento parental verificable. Si sabemos que se recogieron datos de un menor sin consentimiento, los eliminamos de inmediato.",
        ],
        fr: [
          "Ce service ne s'adresse pas aux enfants de moins de 16 ans. Si vous avez moins de 16 ans, vous ne pouvez l'utiliser qu'avec un consentement parental vérifiable. Si nous apprenons que les données d'un mineur ont été collectées sans consentement, nous les supprimons rapidement.",
        ],
      },
    },
    {
      id: "changes",
      heading: { en: "10. Changes and contact", es: "10. Cambios y contacto", fr: "10. Modifications et contact" },
      paragraphs: {
        en: [
          "We may update this policy when the service changes. The date at the top always shows the current version, and material changes will be announced in the app.",
          "Questions: Transcendace Team, transcendance@gmail.com.",
        ],
        es: [
          "Podemos actualizar esta política cuando cambie el servicio. La fecha de arriba muestra siempre la versión vigente, y los cambios relevantes se anunciarán en la app.",
          "Preguntas: Transcendace Team, transcendance@gmail.com.",
        ],
        fr: [
          "Nous pouvons mettre à jour ce document lorsque le service change. La date en haut indique toujours la version en vigueur, et les changements importants seront annoncés dans l'application.",
          "Questions : Transcendace Team, transcendance@gmail.com.",
        ],
      },
    },
  ],
};

export const TERMS_DOC: LegalDoc = {
  slug: "terms",
  updated: "2026-12-01",
  title: { en: "Terms of Service", es: "Términos del servicio", fr: "Conditions d'utilisation" },
  intro: {
    en: "These Terms govern your use of this website, a non-commercial student project maintained by Transcendace Team. By creating an account or playing as a guest, you agree to them.",
    es: "Estos Términos regulan tu uso de esta web, un proyecto estudiantil sin ánimo de lucro mantenido por Transcendace Team. Al crear una cuenta o jugar como invitado, los aceptas.",
    fr: "Les présentes Conditions régissent votre utilisation de ce site web, un projet étudiant sans but lucratif maintenu par Transcendace Team. En créant un compte ou en jouant en invité, vous les acceptez.",
  },
  sections: [
    {
      id: "service",
      heading: { en: "1. The service", es: "1. El servicio", fr: "1. Le service" },
      paragraphs: {
        en: [
          "We provide an arcade game with accounts, leaderboards, tournaments, achievements, friends, and chat. It is a learning project provided free of charge and without any guarantee of availability or fitness for a particular purpose.",
        ],
        es: [
          "Ofrecemos un juego arcade con cuentas, clasificaciones, torneos, logros, amigos y chat. Es un proyecto de aprendizaje, gratuito y sin garantía de disponibilidad ni de adecuación a un fin concreto.",
        ],
        fr: [
          "Nous fournissons un jeu d'arcade avec comptes, classements, tournois, succès, amis et chat. C'est un projet d'apprentissage fourni gratuitement et sans aucune garantie de disponibilité ni d'adéquation à un usage particulier.",
        ],
      },
    },
    {
      id: "account",
      heading: { en: "2. Account and eligibility", es: "2. Cuenta y elegibilidad", fr: "2. Compte et éligibilité" },
      paragraphs: {
        en: [
          "You must be at least 16 years old, or have verifiable parental consent. One account per person. You are responsible for keeping your credentials secret and for everything done under your account.",
          "Usernames, avatars, and profile content must not impersonate others or infringe third-party rights. We may rename or remove content that does.",
        ],
        es: [
          "Debes tener al menos 16 años o contar con consentimiento parental verificable. Una cuenta por persona. Eres responsable de guardar tus credenciales y de todo lo que se haga con tu cuenta.",
          "Nombres, avatares y contenido del perfil no deben suplantar a otros ni vulnerar derechos de terceros. Podemos renombrar o eliminar contenido que lo haga.",
        ],
        fr: [
          "Vous devez avoir au moins 16 ans, ou disposer d'un consentement parental vérifiable. Un compte par personne. Vous êtes responsable de la confidentialité de vos identifiants et de tout ce qui est fait avec votre compte.",
          "Les noms d'utilisateur, avatars et contenus de profil ne doivent pas usurper l'identité d'autrui ni enfreindre les droits de tiers. Nous pouvons renommer ou retirer tout contenu qui le fait.",
        ],
      },
    },
    {
      id: "use",
      heading: { en: "3. Acceptable use", es: "3. Uso aceptable", fr: "3. Usage acceptable" },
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
        fr: [
          "Jouez loyalement : pas de triche, d'exploitation de bogues, d'automatisation du jeu, ni d'ingérence envers les autres joueurs, les parties ou les tournois.",
          "Soyez respectueux dans le chat et les fonctionnalités communautaires : pas de harcèlement, de discours haineux, de spam, de contenu sexuel impliquant des mineurs, ni de contenu illégal de quelque nature que ce soit.",
          "N'essayez pas de violer la sécurité, de sonder d'autres comptes, de surcharger les serveurs, ni de faire de l'ingénierie inverse sur les jetons d'accès ou les mécanismes de session.",
        ],
      },
    },
    {
      id: "content",
      heading: { en: "4. Your content", es: "4. Tu contenido", fr: "4. Votre contenu" },
      paragraphs: {
        en: [
          "You keep ownership of what you post (messages, avatars, usernames), and you grant us a non-exclusive, worldwide, royalty-free licence to store and display it as needed to operate the service.",
          "You warrant that your content is lawful and does not infringe third-party rights. We may remove content that breaches these Terms or the law.",
        ],
        es: [
          "Sigues siendo titular de lo que publicas (mensajes, avatares, nombres), y nos concedes una licencia no exclusiva, mundial y gratuita para almacenarlo y mostrarlo según lo necesite el servicio.",
          "Garantizas que tu contenido es lícito y no vulnera derechos de terceros. Podemos eliminar contenido que incumpla estos Términos o la ley.",
        ],
        fr: [
          "Vous conservez la propriété de ce que vous publiez (messages, avatars, noms d'utilisateur), et vous nous accordez une licence non exclusive, mondiale et gratuite pour le stocker et l'afficher selon les besoins du service.",
          "Vous garantissez que votre contenu est licite et n'enfreint pas les droits de tiers. Nous pouvons retirer tout contenu qui enfreint les présentes Conditions ou la loi.",
        ],
      },
    },
    {
      id: "availability",
      heading: { en: "5. Availability", es: "5. Disponibilidad", fr: "5. Disponibilité" },
      paragraphs: {
        en: [
          "The service may be interrupted for maintenance, hosting limits (including free-tier sleep), or development. Scores, messages, or accounts are provided as-is and may be reset during development without notice.",
          "Guest play requires no account but offers no persistence guarantees: progress may be lost when the session ends.",
        ],
        es: [
          "El servicio puede interrumpirse por mantenimiento, límites del alojamiento (incluida la suspensión del plan gratuito) o desarrollo. Puntuaciones, mensajes o cuentas se ofrecen tal cual y pueden reiniciarse durante el desarrollo sin aviso.",
          "Jugar como invitado no requiere cuenta pero no garantiza persistencia: el progreso puede perderse al terminar la sesión.",
        ],
        fr: [
          "Le service peut être interrompu pour maintenance, limites d'hébergement (y compris la mise en veille des plans gratuits) ou développement. Les scores, messages ou comptes sont fournis tels quels et peuvent être réinitialisés pendant le développement sans préavis.",
          "Le jeu en invité ne requiert aucun compte mais n'offre aucune garantie de persistance : la progression peut être perdue à la fin de la session.",
        ],
      },
    },
    {
      id: "suspension",
      heading: { en: "6. Suspension and termination", es: "6. Suspensión y terminación", fr: "6. Suspension et résiliation" },
      paragraphs: {
        en: [
          "We may warn, mute, suspend, or delete accounts that breach these Terms, cheat, or harm other users. Where reasonable we will explain the reason.",
          "You may stop using the service at any time and request deletion of your account by writing to transcendance@gmail.com. Deletion follows the retention rules in our Privacy Policy.",
        ],
        es: [
          "Podemos advertir, silenciar, suspender o eliminar cuentas que incumplan estos Términos, hagan trampas o perjudiquen a otros. Cuando sea razonable explicaremos el motivo.",
          "Puedes dejar de usar el servicio cuando quieras y pedir la eliminación de tu cuenta escribiendo a transcendance@gmail.com. La eliminación sigue las reglas de conservación de la Política de privacidad.",
        ],
        fr: [
          "Nous pouvons avertir, mettre en sourdine, suspendre ou supprimer les comptes qui enfreignent les présentes Conditions, trichent ou nuisent à d'autres utilisateurs. Lorsque c'est raisonnable, nous expliquerons le motif.",
          "Vous pouvez cesser d'utiliser le service à tout moment et demander la suppression de votre compte en écrivant à transcendance@gmail.com. La suppression suit les règles de conservation de notre Politique de confidentialité.",
        ],
      },
    },
    {
      id: "liability",
      heading: { en: "7. Disclaimer and liability", es: "7. Exención y responsabilidad", fr: "7. Exclusion et responsabilité" },
      paragraphs: {
        en: [
          "To the maximum extent permitted by law, the service is provided “as is”, without warranties of any kind. Nothing here limits liability that cannot be limited under applicable consumer law.",
          "Our liability for any claim arising from the use of this free student project is limited to the amounts you paid to use it — that is, zero — except where the law provides otherwise.",
        ],
        es: [
          "En la máxima medida permitida por la ley, el servicio se presta «tal cual», sin garantías de ningún tipo. Nada de lo aquí dispuesto limita la responsabilidad que no pueda limitarse según la ley de consumo aplicable.",
          "Nuestra responsabilidad por cualquier reclamación derivada del uso de este proyecto estudiantil gratuito se limita a lo que hayas pagado por usarlo —es decir, cero— salvo que la ley disponga otra cosa.",
        ],
        fr: [
          "Dans toute la mesure permise par la loi, le service est fourni « tel quel », sans garantie d'aucune sorte. Rien ici ne limite la responsabilité qui ne peut pas être limitée selon le droit de la consommation applicable.",
          "Notre responsabilité pour toute réclamation découlant de l'utilisation de ce projet étudiant gratuit est limitée aux montants que vous avez payés pour l'utiliser — c'est-à-dire zéro — sauf disposition légale contraire.",
        ],
      },
    },
    {
      id: "changes",
      heading: { en: "8. Changes to these Terms", es: "8. Cambios de estos Términos", fr: "8. Modifications des présentes Conditions" },
      paragraphs: {
        en: [
          "We may update these Terms as the project evolves. The date at the top shows the current version. Material changes will be announced in the app; continued use after they take effect means you accept them.",
        ],
        es: [
          "Podemos actualizar estos Términos a medida que evolucione el proyecto. La fecha de arriba muestra la versión vigente. Los cambios relevantes se anunciarán en la app; seguir usando el servicio tras su entrada en vigor implica aceptarlos.",
        ],
        fr: [
          "Nous pouvons mettre à jour les présentes Conditions au fur et à mesure de l'évolution du projet. La date en haut indique la version en vigueur. Les changements importants seront annoncés dans l'application ; continuer à utiliser le service après leur entrée en vigueur vaut acceptation.",
        ],
      },
    },
    {
      id: "contact",
      heading: { en: "9. Contact and applicable law", es: "9. Contacto y ley aplicable", fr: "9. Contact et loi applicable" },
      paragraphs: {
        en: [
          "Contact: Transcendace Team, transcendance@gmail.com. These Terms are governed by Spanish law. EU consumers keep the mandatory protection of their country of residence.",
        ],
        es: [
          "Contacto: Transcendace Team, transcendance@gmail.com. Estos Términos se rigen por la ley española. Los consumidores de la UE conservan la protección imperativa de su país de residencia.",
        ],
        fr: [
          "Contact : Transcendace Team, transcendance@gmail.com. Les présentes Conditions sont régies par le droit espagnol. Les consommateurs de l'UE conservent la protection impérative de leur pays de résidence.",
        ],
      },
    },
  ],
};
