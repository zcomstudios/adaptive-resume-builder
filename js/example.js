'use strict';
/* Built-in example content (schema-1 template format, converted on load). */
const EXAMPLE_V1 = {
 "meta": {
  "name": "Example - Software Engineer"
 },
 "params": [
  {
   "key": "company",
   "value": "Acme Corp"
  },
  {
   "key": "role",
   "value": "Senior Backend Engineer"
  },
  {
   "key": "years",
   "value": "8"
  }
 ],
 "profile": {
  "name": "Alex Morgan",
  "title": "{{role}}",
  "email": "alex.morgan@example.com",
  "phone": "(555) 010-2030",
  "location": "Seattle, WA",
  "links": "linkedin.com/in/alexmorgan | https://linkedin.com/in/alexmorgan\ngithub.com/alexmorgan | https://github.com/alexmorgan"
 },
 "sections": [
  {
   "id": "summary",
   "title": "Summary",
   "type": "text",
   "enabled": true,
   "placement": "main",
   "items": [
    {
     "id": "sum-be",
     "tags": [
      "backend",
      "distributed systems",
      "python",
      "go",
      "aws"
     ],
     "text": "Backend engineer with {{years}} years building high-throughput distributed systems in Python and Go on AWS. Excited to bring reliability and performance expertise to {{company}} as a {{role}}."
    },
    {
     "id": "sum-fe",
     "tags": [
      "frontend",
      "react",
      "typescript",
      "ui"
     ],
     "text": "Product-minded engineer with {{years}} years shipping accessible, fast React/TypeScript interfaces. Eager to help {{company}} deliver polished user experiences as a {{role}}."
    },
    {
     "id": "sum-lead",
     "tags": [
      "leadership",
      "management",
      "mentoring",
      "strategy"
     ],
     "text": "Engineering lead with {{years}} years growing teams and delivering platform roadmaps. Looking to scale engineering impact at {{company}} as a {{role}}."
    }
   ]
  },
  {
   "id": "exp",
   "title": "Experience",
   "type": "entries",
   "enabled": true,
   "placement": "main",
   "maxItems": 0,
   "maxBullets": 4,
   "sort": "original",
   "items": [
    {
     "id": "exp1",
     "heading": "Senior Software Engineer",
     "subheading": "Northwind Logistics",
     "location": "Seattle, WA",
     "start": "2021",
     "end": "Present",
     "tags": [
      "backend",
      "aws"
     ],
     "bullets": [
      {
       "id": "b11",
       "tags": [
        "go",
        "kafka",
        "distributed systems",
        "performance"
       ],
       "text": "Re-architected the shipment-event pipeline in **Go** and Kafka, raising throughput 6x to 120k events/s while cutting p99 latency 70%."
      },
      {
       "id": "b12",
       "tags": [
        "aws",
        "terraform",
        "kubernetes",
        "devops"
       ],
       "text": "Migrated 40+ services to Kubernetes on AWS with Terraform, reducing infrastructure cost by $480k/yr."
      },
      {
       "id": "b13",
       "tags": [
        "leadership",
        "mentoring"
       ],
       "text": "Mentored 6 engineers; introduced design reviews adopted across a 60-person org."
      },
      {
       "id": "b14",
       "tags": [
        "python",
        "postgresql",
        "sql"
       ],
       "text": "Built a Python/PostgreSQL pricing service handling 15M quotes/day with 99.99% availability."
      },
      {
       "id": "b15",
       "tags": [
        "react",
        "typescript",
        "frontend"
       ],
       "text": "Delivered an internal React/TypeScript ops dashboard used daily by 300 dispatchers."
      },
      {
       "id": "b16",
       "tags": [
        "observability",
        "sre",
        "reliability"
       ],
       "text": "Led on-call reform and SLO-based alerting (Prometheus, Grafana), cutting pages 55%."
      }
     ]
    },
    {
     "id": "exp2",
     "heading": "Software Engineer",
     "subheading": "Brightline Health",
     "location": "Remote",
     "start": "2018",
     "end": "2021",
     "tags": [
      "backend",
      "healthcare"
     ],
     "bullets": [
      {
       "id": "b21",
       "tags": [
        "python",
        "django",
        "api"
       ],
       "text": "Designed REST and GraphQL APIs in Python/Django serving 2M patients across 30 clinics."
      },
      {
       "id": "b22",
       "tags": [
        "security",
        "compliance",
        "hipaa"
       ],
       "text": "Implemented HIPAA-compliant audit logging and field-level encryption."
      },
      {
       "id": "b23",
       "tags": [
        "react",
        "frontend",
        "accessibility"
       ],
       "text": "Rebuilt patient intake flow in React; WCAG 2.1 AA compliant, completion rate +23%."
      },
      {
       "id": "b24",
       "tags": [
        "ci/cd",
        "testing",
        "devops"
       ],
       "text": "Cut CI time from 40 to 9 minutes via test parallelization and caching."
      }
     ]
    },
    {
     "id": "exp3",
     "heading": "Junior Developer",
     "subheading": "Pixel & Pine Studio",
     "location": "Portland, OR",
     "start": "2016",
     "end": "2018",
     "tags": [
      "frontend",
      "javascript"
     ],
     "bullets": [
      {
       "id": "b31",
       "tags": [
        "javascript",
        "frontend"
       ],
       "text": "Built responsive marketing sites and e-commerce storefronts for 25+ clients."
      },
      {
       "id": "b32",
       "tags": [
        "php",
        "mysql"
       ],
       "text": "Maintained PHP/MySQL CMS plugins with 10k+ installs."
      }
     ]
    }
   ]
  },
  {
   "id": "proj",
   "title": "Projects",
   "type": "entries",
   "enabled": true,
   "placement": "main",
   "maxItems": 2,
   "maxBullets": 2,
   "sort": "relevance",
   "items": [
    {
     "id": "p1",
     "heading": "tracekit",
     "subheading": "Open-source Go tracing library",
     "start": "2023",
     "end": "",
     "tags": [
      "go",
      "observability",
      "open source"
     ],
     "bullets": [
      {
       "id": "pb11",
       "tags": [
        "go",
        "opentelemetry"
       ],
       "text": "OpenTelemetry-compatible tracing with zero-allocation hot path; 1.8k GitHub stars."
      }
     ]
    },
    {
     "id": "p2",
     "heading": "ui-kit-a11y",
     "subheading": "Accessible React component library",
     "start": "2022",
     "end": "",
     "tags": [
      "react",
      "typescript",
      "accessibility",
      "frontend"
     ],
     "bullets": [
      {
       "id": "pb21",
       "tags": [
        "react",
        "typescript"
       ],
       "text": "40 headless, fully keyboard-navigable components; used by 3 companies in production."
      }
     ]
    },
    {
     "id": "p3",
     "heading": "Fleet ML Forecaster",
     "subheading": "Demand forecasting side project",
     "start": "2020",
     "end": "",
     "tags": [
      "python",
      "machine learning",
      "data"
     ],
     "bullets": [
      {
       "id": "pb31",
       "tags": [
        "python",
        "pandas",
        "machine learning"
       ],
       "text": "Gradient-boosted demand model (Python, pandas, LightGBM) with 12% lower MAPE than baseline."
      }
     ]
    }
   ]
  },
  {
   "id": "skills",
   "title": "Skills",
   "type": "skills",
   "enabled": true,
   "placement": "side",
   "maxItems": 0,
   "sort": "relevance",
   "items": [
    {
     "id": "s1",
     "label": "Languages",
     "skills": "Python, Go, TypeScript, JavaScript, SQL, PHP"
    },
    {
     "id": "s2",
     "label": "Backend & Data",
     "skills": "Kafka, PostgreSQL, Redis, Django, GraphQL, REST, gRPC"
    },
    {
     "id": "s3",
     "label": "Cloud & DevOps",
     "skills": "AWS, Kubernetes, Terraform, Docker, CI/CD, Prometheus, Grafana"
    },
    {
     "id": "s4",
     "label": "Frontend",
     "skills": "React, Next.js, Accessibility (WCAG), CSS"
    }
   ]
  },
  {
   "id": "edu",
   "title": "Education",
   "type": "entries",
   "enabled": true,
   "placement": "side",
   "maxItems": 0,
   "maxBullets": 0,
   "sort": "original",
   "items": [
    {
     "id": "e1",
     "heading": "B.S. Computer Science",
     "subheading": "University of Washington",
     "start": "2012",
     "end": "2016",
     "tags": [],
     "bullets": []
    }
   ]
  },
  {
   "id": "certs",
   "title": "Certifications",
   "type": "list",
   "enabled": true,
   "placement": "side",
   "maxItems": 3,
   "sort": "relevance",
   "items": [
    {
     "id": "c1",
     "tags": [
      "aws",
      "cloud"
     ],
     "text": "AWS Certified Solutions Architect - Professional (2023)"
    },
    {
     "id": "c2",
     "tags": [
      "kubernetes",
      "devops"
     ],
     "text": "Certified Kubernetes Administrator (2022)"
    },
    {
     "id": "c3",
     "tags": [
      "security"
     ],
     "text": "CompTIA Security+ (2019)"
    },
    {
     "id": "c4",
     "tags": [
      "management",
      "agile"
     ],
     "text": "Certified ScrumMaster (2020)"
    }
   ]
  }
 ],
 "target": {
  "jobText": "",
  "keywords": "",
  "autoTailor": true,
  "highlight": true
 },
 "theme": {
  "layout": "classic",
  "font": "sans",
  "size": 10.5,
  "accent": "#1f4e79",
  "density": "normal",
  "paper": "letter",
  "margin": 0.6,
  "guides": true,
  "zoom": 100
 }
};

const EXAMPLE_JD_FRONTEND = "Globex is hiring a Senior Frontend Engineer to build accessible React and TypeScript interfaces for our design system. You will own component architecture, accessibility (WCAG 2.1 AA), testing and CI/CD for the web platform. Nice to have: Next.js, GraphQL, mentoring experience. React and TypeScript required.";

/** Example database: master content plus two variants that tailor it differently. */
function exampleDB(){
  const db = newDB();
  const master = importV1(db, EXAMPLE_V1, { name:"Backend roles (example)", select:true });
  const fe = duplicateVariant(db, master, "Frontend roles (example)");
  fe.params = [{ key:"company", value:"Globex" }, { key:"role", value:"Senior Frontend Engineer" }];
  fe.target.jobText = EXAMPLE_JD_FRONTEND;
  fe.theme.layout = "modern";
  return normalizeDB(db);
}
