import { FileText, Info, Mail, PackageCheck, ReceiptText, Scale, ShieldCheck } from "lucide-react";

// ponytail: fill these in before go-live. The About, Contact and policy pages all read them, and
// show the [bracketed] text as is until then.
export const COMPANY = {
  name: "[Company legal name]",
  address: "[Registered office address]",
  email: "support@3billionpairs.com", // for labs; alerts go to admin@ (src/lib/notify.ts)
  phone: "+91 77770 75544, +91 93508 88701, +91 97011 14611",
  hours: "[Support hours, e.g. Monday to Saturday, 9 am to 6 pm IST]",
  grievanceOfficer: "[Grievance officer's name]",
  grievanceEmail: "[grievance@your-domain]",
  dataRegion: "[region where the portal's database is hosted]",
  updated: "30 November 2026",
};

/** Public pages, linked from the sign-in page and Settings. */
export const INFO_PAGES = [
  { href: "/about", label: "About", icon: Info },
  { href: "/contact", label: "Contact", icon: Mail },
  { href: "/terms", label: "Terms and conditions", icon: FileText },
  { href: "/privacy", label: "Privacy policy", icon: ShieldCheck },
  { href: "/refunds", label: "Refund and return policy", icon: ReceiptText },
  { href: "/shipping", label: "Shipping and delivery", icon: PackageCheck },
  { href: "/disclaimer", label: "Disclaimer", icon: Scale },
];
