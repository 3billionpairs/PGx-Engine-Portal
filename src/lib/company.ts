import { FileText, Info, Mail, PackageCheck, ReceiptText, Scale, ShieldCheck } from "lucide-react";

// ponytail: fill these in before go-live. The About, Contact and policy pages all read them, and
// show the [bracketed] text as is until then.
export const COMPANY = {
  name: "3BILLIONPAIRS TECHNOLOGIES PRIVATE LIMITED",
  address: "Plot No 10, Sy No 160, 161 and 423, 4th Floor, Narsingi, Rajendranagar, K.V. Rangareddy 500075, Telangana, India",
  email: "support@3billionpairs.com", // for labs; alerts go to admin@ (src/lib/notify.ts)
  phone: "+91 77770 75544, +91 93508 88701, +91 97011 14611",
  hours: "Monday to Saturday, 9 am to 6 pm IST",
  grievanceOfficer: "", // a named person is better (IT Rules); left out of the text while empty
  grievanceEmail: "support@3billionpairs.com",
  dataRegion: "India (Mumbai)",
  updated: "1 December 2026",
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
