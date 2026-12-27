import { PERSON, ROLE_AND_COMPANY, SOCIAL_PROFILES } from "../consts";

export function personId(site: URL): string {
  return new URL("/#person", site).href;
}

export function websiteSchema(site: URL) {
  return {
    "@type": "WebSite",
    "@id": new URL("/#website", site).href,
    name: PERSON.name,
    alternateName: site.hostname,
    url: new URL("/", site).href,
    publisher: { "@id": personId(site) },
  };
}

export function personSchema(site: URL) {
  return {
    "@type": "Person",
    "@id": personId(site),
    name: PERSON.name,
    url: new URL("/", site).href,
    description: `${PERSON.description} ${ROLE_AND_COMPANY} in ${PERSON.location}.`,
    jobTitle: PERSON.role,
    worksFor: { "@type": "Organization", name: PERSON.company },
    knowsAbout: PERSON.knowsAbout,
    alumniOf: PERSON.alumniOf,
    sameAs: Object.values(SOCIAL_PROFILES).map((profile) => profile.url),
  };
}
