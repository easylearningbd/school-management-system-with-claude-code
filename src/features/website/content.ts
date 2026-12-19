// Everything the public website says (OQ-30: static content, one file). The
// school's name and logo come from SCHOOL_INFO (OQ-33). The contact details
// are placeholders copied from the design (docs/design/screens/home.html):
// replace them, the texts, the events and the posts here.
// A picture with no `src` shows a placeholder with its caption; give it a
// path under public/website/ to show a real photo. Never hotlink.
import {
  BookOpenText,
  Building2,
  GraduationCap,
  MapPinned,
  Network,
  Presentation,
  Trophy,
  UserRoundCheck,
  UsersRound,
  type LucideIcon,
} from "lucide-react";
import type { Picture } from "@/components/shared/picture-slot";
import { SCHOOL_INFO } from "@/lib/school";

export type { Picture };

const NAME = SCHOOL_INFO.name;

export type SocialNetwork = "facebook" | "twitter" | "pinterest" | "instagram";

/** A social profile; no href = not set up yet (shown as unavailable). */
export type SocialLink = {
  network: SocialNetwork;
  label: string;
  href?: string;
};

export const CONTACT = {
  phone: "+880 1700-000148",
  email: "info@sunrise.school",
  address: "House 148, Road 13/B, Block E, Banani, Dhaka 1213",
  officeHours: "Sunday to Thursday, 08:00 to 15:00",
} as const;

export const SOCIAL_LINKS: readonly SocialLink[] = [
  { network: "facebook", label: "Facebook" },
  { network: "twitter", label: "Twitter" },
  { network: "pinterest", label: "Pinterest" },
  { network: "instagram", label: "Instagram" },
];

export const SITE_DESCRIPTION = `${NAME} teaches classes One to Ten with caring teachers, a safe campus and a balanced curriculum.`;

export const FOOTER = {
  description: `A school for classes One to Ten in Banani, Dhaka. Caring teachers, a safe campus and a calm start to every day since 2001.`,
  newsletter: {
    title: "Subscribe To Newsletter",
    text: "Join Us And Get Weekly Inspiration",
    placeholder: "Type Email Address",
    button: "Subscribe",
  },
} as const;

// P-01 Home ------------------------------------------------------------------

export type Slide = { heading: string; text: string; picture: Picture };

export const HERO_SLIDES: readonly Slide[] = [
  {
    heading: "Where Curiosity Becomes Achievement",
    text: "Experienced teachers, modern classrooms and a balanced curriculum that bring out the best in every student.",
    picture: { caption: "Students in a classroom" },
  },
  {
    heading: "A Safe Place To Learn And Grow",
    text: "A caring community, a secure campus and a calm daily routine help every child feel at home.",
    picture: { caption: "School campus" },
  },
  {
    heading: "Admissions Open For The New Session",
    text: "Apply online in a few minutes, and our office will guide you through the next steps.",
    picture: { caption: "Students at assembly" },
  },
];

export type Stat = { value: string; label: string; icon: LucideIcon };

/** Fixed numbers (OQ-30), not live counts. */
export const STATS: readonly Stat[] = [
  { value: "20+", label: "Curriculum", icon: BookOpenText },
  { value: "1200+", label: "Students", icon: GraduationCap },
  { value: "85+", label: "Expert Teachers", icon: Presentation },
  { value: "1500+", label: "Users", icon: UsersRound },
];

export const STATEMENT = {
  title: `Statement Of ${NAME}`,
  mission: {
    title: "Mission Statement",
    text: "To provide a safe, inclusive and stimulating learning environment where every student is encouraged to reach their full academic, social and personal potential.",
  },
  vision: {
    title: "Vision Statement",
    text: "To be a leading school recognised for academic excellence, strong character and innovation, preparing students to become confident, responsible and lifelong learners.",
  },
  picture: { caption: "School building" } satisfies Picture,
} as const;

export type StudyCard = { title: string; text: string; icon: LucideIcon };

export const STUDY = {
  title: `Study at ${NAME}`,
  intro:
    "Discover a school community built on quality teaching, caring support and opportunities for every learner to shine.",
  picture: { caption: "Students working together" } satisfies Picture,
  cards: [
    {
      title: "Qualified Teachers",
      text: "Our experienced and caring teachers guide every student with personal attention and proven teaching methods.",
      icon: UserRoundCheck,
    },
    {
      title: "Modern Facilities",
      text: "Smart classrooms, science labs, a well-stocked library and safe play areas support learning every day.",
      icon: Building2,
    },
    {
      title: "Holistic Development",
      text: "Sports, arts, clubs and community activities help students build confidence, teamwork and leadership.",
      icon: Trophy,
    },
  ] satisfies StudyCard[],
};

export type ExploreTab = { label: string; text: string };

export const EXPLORE = {
  title: `Explore ${NAME}`,
  quote:
    "“We Educate Knowledge & Essential Skills” reflects our commitment to both strong academic foundations and the practical skills students need for life.",
  picture: {
    caption: "Students raising their hands in class",
  } satisfies Picture,
  tabs: [
    {
      label: "Campus Life",
      text: "Our green, secure campus is a welcoming place to learn and make friends. Students enjoy clubs, cultural programs and celebrations throughout the year that make school life memorable.",
    },
    {
      label: "Academic",
      text: "Classes One to Ten follow the national curriculum, taught in small groups with regular class tests, half-yearly and annual exams, and extra help for anyone who needs it.",
    },
    {
      label: "Athletics",
      text: "Football, cricket, athletics and indoor games run all year, with an annual sports day where every class takes part and every effort is cheered.",
    },
    {
      label: "School",
      text: "A calm daily routine, caring teachers and close contact with families help every child feel safe, valued and ready to learn each morning.",
    },
  ] satisfies ExploreTab[],
};

export const EXCELLENCE = {
  title: "Excellence In Teaching And Learning",
  intro:
    "Dedicated teachers, a well-rounded curriculum and modern facilities come together to provide endless opportunities for every student.",
  items: [
    "Highly qualified and caring teachers",
    "Better career prospects",
    "Modern classrooms and digital learning",
    "Sports and co-curricular activities",
  ],
} as const;

/** A school event; `date` is YYYY-MM-DD, times are HH:MM (24-hour). */
export type SchoolEvent = {
  title: string;
  date: string;
  start: string;
  end: string;
};

export const EVENTS = {
  title: "What's Coming Up?",
  intro:
    "Stay up to date with the latest events, programs and activities happening at our school.",
  picture: { caption: "Students playing football" } satisfies Picture,
  items: [
    {
      title: "Teacher vs. Student Competition",
      date: "2026-12-10",
      start: "10:00",
      end: "12:00",
    },
    { title: "Career Day", date: "2026-12-09", start: "09:00", end: "13:00" },
    {
      title: "Pie a Teacher",
      date: "2026-12-08",
      start: "11:00",
      end: "12:00",
    },
    {
      title: "Graduation Celebration",
      date: "2026-12-07",
      start: "15:00",
      end: "18:00",
    },
  ] satisfies SchoolEvent[],
};

/** A blog post; `date` is YYYY-MM-DD. There is no post page yet. */
export type BlogPost = {
  title: string;
  excerpt: string;
  date: string;
  picture: Picture;
};

export const BLOG = {
  title: "Latest From Our Blog",
  intro:
    "Read the latest news, stories and achievements from our students, teachers and school community.",
  posts: [
    {
      title: "Excellent Results in the Secondary School Certificate Exams",
      excerpt:
        "Our students achieved outstanding results this year, with a high number of top grades across science, commerce and humanities.",
      date: "2026-11-18",
      picture: { caption: "Students studying together" },
    },
    {
      title: "Teachers Complete Training on Modern Teaching Methods",
      excerpt:
        "Our teachers completed a professional development program focused on active learning, classroom technology and student assessment.",
      date: "2026-11-19",
      picture: { caption: "Teachers in a training session" },
    },
    {
      title: "Workshop on Digital Safety for Students and Parents",
      excerpt:
        "Experts shared practical tips on staying safe online, protecting personal information and building healthy screen-time habits.",
      date: "2026-11-20",
      picture: { caption: "Students using laptops" },
    },
    {
      title: "Admission Open for the 2027 Academic Session",
      excerpt:
        "Applications are now open for all classes. Parents can apply online through our website in a few minutes.",
      date: "2026-11-21",
      picture: { caption: "Students on the playground" },
    },
  ] satisfies BlogPost[],
};

export const GALLERY_CATEGORIES = [
  "Admission",
  "Annual Program",
  "Awards",
  "Curriculum",
] as const;
export type GalleryCategory = (typeof GALLERY_CATEGORIES)[number];

export type GalleryItem = Picture & { category: GalleryCategory };

export const GALLERY = {
  title: "Our Gallery",
  intro:
    "A glimpse into everyday life at our school: classrooms, events, celebrations and achievements.",
  items: [
    { caption: "Admission day", category: "Admission" },
    { caption: "New students' first morning", category: "Admission" },
    { caption: "Parents at the admission desk", category: "Admission" },
    { caption: "Annual sports day", category: "Annual Program" },
    { caption: "Cultural program on stage", category: "Annual Program" },
    { caption: "Science fair", category: "Annual Program" },
    { caption: "Prize-giving ceremony", category: "Awards" },
    { caption: "Debate champions", category: "Awards" },
    { caption: "Art competition winners", category: "Awards" },
    { caption: "Chemistry lab class", category: "Curriculum" },
    { caption: "Reading corner", category: "Curriculum" },
    { caption: "Computer lab", category: "Curriculum" },
  ] satisfies GalleryItem[],
};

// P-02 About -----------------------------------------------------------------

export type AboutFeature = {
  title: string;
  text: string;
  icon: LucideIcon;
  picture: Picture;
};

export const ABOUT = {
  title: "About Us",
  /** The About statement shows the mission only (PRD §10.3). */
  statement: {
    title: STATEMENT.title,
    mission: STATEMENT.mission,
    picture: { caption: "School building" } satisfies Picture,
  },
  features: [
    {
      title: "Special Campus Tour",
      text: "Visit our campus to see our classrooms, science labs, library and sports facilities. Our team will guide you through daily school life and answer your questions about admission, curriculum and student support.",
      icon: MapPinned,
      picture: { caption: "Campus tour" },
    },
    {
      title: "Graduation",
      text: "Every year we celebrate our graduating students as they move on to the next stage of their education. Our graduates leave with strong academic results, good values and the confidence to succeed.",
      icon: GraduationCap,
      picture: { caption: "Graduation day" },
    },
    {
      title: "Powerful Alumni",
      text: "Our alumni have gone on to excel in medicine, engineering, business, public service and the arts. Many stay connected with the school as mentors, guest speakers and supporters of current students.",
      icon: Network,
      picture: { caption: "Alumni meeting" },
    },
  ] satisfies AboutFeature[],
};

export type FeaturedTeacher = {
  name: string;
  subject: string;
  picture: Picture;
};

/** Placeholders until real teachers are chosen: no invented people. */
export const FEATURED_TEACHERS = {
  title: "Our Featured Teachers",
  teachers: [
    "Mathematics",
    "English",
    "Bangla",
    "General Science",
    "Physics",
    "Chemistry",
    "ICT",
    "Physical Education",
  ].map((subject): FeaturedTeacher => ({
    name: "Teacher Name",
    subject,
    picture: { caption: "Teacher photo" },
  })),
};
