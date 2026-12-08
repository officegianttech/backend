/** Platform taxonomy seed source. Slugs are stable identifiers. */

export type CategoryTreeChild = {
  slug: string;
  name: string;
};

export type CategoryTreeGroup = {
  slug: string;
  name: string;
  children: readonly CategoryTreeChild[];
};

export const CATEGORY_TREE = [
  {
    "slug": "paper-notebooks",
    "name": "Paper & Notebooks",
    "children": [
      {
        "slug": "copy-multipurpose-paper",
        "name": "Copy & multipurpose paper"
      },
      {
        "slug": "notebooks-exercise-books",
        "name": "Notebooks & exercise books"
      },
      {
        "slug": "notepads-sticky-pads",
        "name": "Notepads & sticky pads"
      },
      {
        "slug": "specialist-paper",
        "name": "Specialist paper"
      },
      {
        "slug": "paper-envelopes",
        "name": "Envelopes (paper)"
      }
    ]
  },
  {
    "slug": "writing-correction",
    "name": "Writing & Correction",
    "children": [
      {
        "slug": "ballpoint-gel-pens",
        "name": "Ballpoint & gel pens"
      },
      {
        "slug": "fountain-pens-refills",
        "name": "Fountain pens & refills"
      },
      {
        "slug": "pencils-mechanical",
        "name": "Pencils & mechanical pencils"
      },
      {
        "slug": "markers-permanent",
        "name": "Markers & permanent markers"
      },
      {
        "slug": "highlighters",
        "name": "Highlighters"
      },
      {
        "slug": "correction-fluid-tape",
        "name": "Correction fluid & tape"
      },
      {
        "slug": "erasers-sharpeners",
        "name": "Erasers & sharpeners"
      }
    ]
  },
  {
    "slug": "filing-organisation",
    "name": "Filing & Organisation",
    "children": [
      {
        "slug": "file-folders-hanging",
        "name": "File folders & hanging files"
      },
      {
        "slug": "ring-binders-lever-arch",
        "name": "Ring binders & lever arch"
      },
      {
        "slug": "document-wallets-box-files",
        "name": "Document wallets & box files"
      },
      {
        "slug": "dividers-indexes",
        "name": "Dividers & indexes"
      },
      {
        "slug": "clips-pins-bands",
        "name": "Clips, pins & rubber bands"
      },
      {
        "slug": "desk-organisers-trays",
        "name": "Desk organisers & trays"
      },
      {
        "slug": "archive-boxes",
        "name": "Archive boxes"
      }
    ]
  },
  {
    "slug": "desktop-essentials",
    "name": "Desktop Essentials",
    "children": [
      {
        "slug": "staplers-staples",
        "name": "Staplers & staples"
      },
      {
        "slug": "hole-punches",
        "name": "Hole punches"
      },
      {
        "slug": "adhesive-tape-dispensers",
        "name": "Adhesive tape & dispensers"
      },
      {
        "slug": "glue-adhesives",
        "name": "Glue & adhesives"
      },
      {
        "slug": "scissors-cutters",
        "name": "Scissors & cutters"
      },
      {
        "slug": "sticky-notes-flags",
        "name": "Sticky notes & flags"
      },
      {
        "slug": "rubber-stamps-ink-pads",
        "name": "Rubber stamps & ink pads"
      }
    ]
  },
  {
    "slug": "calendars-planners",
    "name": "Calendars & Planners",
    "children": [
      {
        "slug": "desk-diaries",
        "name": "Desk diaries"
      },
      {
        "slug": "wall-calendars",
        "name": "Wall calendars"
      },
      {
        "slug": "planners-organisers",
        "name": "Planners & organisers"
      },
      {
        "slug": "appointment-books",
        "name": "Appointment books"
      }
    ]
  },
  {
    "slug": "presentation-display",
    "name": "Presentation & Display",
    "children": [
      {
        "slug": "whiteboards-chalkboards",
        "name": "Whiteboards & chalkboards"
      },
      {
        "slug": "flipcharts-easels",
        "name": "Flipcharts & easels"
      },
      {
        "slug": "notice-pinboards",
        "name": "Notice boards & pinboards"
      },
      {
        "slug": "projector-screens-stands",
        "name": "Projector screens & stands"
      },
      {
        "slug": "presentation-remotes",
        "name": "Pointers & presentation remotes"
      },
      {
        "slug": "display-frames-signage",
        "name": "Display frames & signage"
      }
    ]
  },
  {
    "slug": "printing-consumables",
    "name": "Printing & Consumables",
    "children": [
      {
        "slug": "inkjet-printers",
        "name": "Inkjet printers"
      },
      {
        "slug": "laser-printers",
        "name": "Laser printers"
      },
      {
        "slug": "multifunction-printers",
        "name": "Multifunction printers"
      },
      {
        "slug": "ink-cartridges",
        "name": "Ink cartridges"
      },
      {
        "slug": "toner-cartridges",
        "name": "Toner cartridges"
      },
      {
        "slug": "drum-maintenance-kits",
        "name": "Drum units & maintenance kits"
      },
      {
        "slug": "labels-label-makers",
        "name": "Labels & label makers"
      },
      {
        "slug": "laminators-pouches",
        "name": "Laminators & pouches"
      },
      {
        "slug": "binding-machines-combs",
        "name": "Binding machines & combs"
      }
    ]
  },
  {
    "slug": "computers-accessories",
    "name": "Computers & Accessories",
    "children": [
      {
        "slug": "laptops",
        "name": "Laptops"
      },
      {
        "slug": "desktop-pcs",
        "name": "Desktop PCs"
      },
      {
        "slug": "monitors",
        "name": "Monitors"
      },
      {
        "slug": "keyboards-mice",
        "name": "Keyboards & mice"
      },
      {
        "slug": "webcams-headsets",
        "name": "Webcams & headsets"
      },
      {
        "slug": "laptop-bags-sleeves",
        "name": "Laptop bags & sleeves"
      },
      {
        "slug": "laptop-stands-docks",
        "name": "Laptop stands & docks"
      },
      {
        "slug": "ups-power-accessories",
        "name": "UPS & power accessories"
      }
    ]
  },
  {
    "slug": "networking-storage",
    "name": "Networking & Storage",
    "children": [
      {
        "slug": "routers-access-points",
        "name": "Routers & access points"
      },
      {
        "slug": "network-switches",
        "name": "Network switches"
      },
      {
        "slug": "cables-adapters",
        "name": "Cables & adapters"
      },
      {
        "slug": "external-hard-drives",
        "name": "External hard drives"
      },
      {
        "slug": "flash-drives-memory-cards",
        "name": "Flash drives & memory cards"
      },
      {
        "slug": "nas-server-accessories",
        "name": "NAS & server accessories"
      }
    ]
  },
  {
    "slug": "office-machines",
    "name": "Office Machines",
    "children": [
      {
        "slug": "paper-shredders",
        "name": "Paper shredders"
      },
      {
        "slug": "scanners",
        "name": "Scanners"
      },
      {
        "slug": "photocopiers",
        "name": "Photocopiers"
      },
      {
        "slug": "calculators",
        "name": "Calculators"
      },
      {
        "slug": "time-clocks-attendance",
        "name": "Time clocks & attendance"
      },
      {
        "slug": "binding-guillotines",
        "name": "Binding & guillotines"
      }
    ]
  },
  {
    "slug": "office-furniture",
    "name": "Office Furniture",
    "children": [
      {
        "slug": "task-ergonomic-chairs",
        "name": "Task & ergonomic chairs"
      },
      {
        "slug": "executive-chairs",
        "name": "Executive chairs"
      },
      {
        "slug": "visitor-conference-chairs",
        "name": "Visitor & conference chairs"
      },
      {
        "slug": "office-desks-workstations",
        "name": "Office desks & workstations"
      },
      {
        "slug": "meeting-conference-tables",
        "name": "Meeting & conference tables"
      },
      {
        "slug": "filing-cabinets",
        "name": "Filing cabinets"
      },
      {
        "slug": "bookshelves-storage",
        "name": "Bookshelves & storage units"
      },
      {
        "slug": "reception-furniture",
        "name": "Reception furniture"
      },
      {
        "slug": "soft-seating-lounge",
        "name": "Soft seating & lounge"
      }
    ]
  },
  {
    "slug": "hygiene-cleaning",
    "name": "Hygiene & Cleaning",
    "children": [
      {
        "slug": "toilet-paper-hand-towels",
        "name": "Toilet paper & hand towels"
      },
      {
        "slug": "hand-soap-sanitisers",
        "name": "Hand soap & sanitisers"
      },
      {
        "slug": "cleaning-chemicals",
        "name": "Cleaning chemicals"
      },
      {
        "slug": "mops-brooms-buckets",
        "name": "Mops, brooms & buckets"
      },
      {
        "slug": "bin-liners-waste-bins",
        "name": "Bin liners & waste bins"
      },
      {
        "slug": "air-fresheners",
        "name": "Air fresheners"
      },
      {
        "slug": "cleaning-gloves-cloths",
        "name": "Cleaning gloves & cloths"
      }
    ]
  },
  {
    "slug": "breakroom-pantry",
    "name": "Breakroom & Pantry",
    "children": [
      {
        "slug": "coffee-tea",
        "name": "Coffee & tea"
      },
      {
        "slug": "sugar-milk-creamer",
        "name": "Sugar, milk & creamer"
      },
      {
        "slug": "water-soft-drinks",
        "name": "Water & soft drinks"
      },
      {
        "slug": "snacks-biscuits",
        "name": "Snacks & biscuits"
      },
      {
        "slug": "disposable-cups-cutlery",
        "name": "Disposable cups & cutlery"
      },
      {
        "slug": "kitchen-roll-tissues",
        "name": "Kitchen roll & tissues"
      },
      {
        "slug": "water-dispensers-coolers",
        "name": "Water dispensers & coolers"
      }
    ]
  },
  {
    "slug": "safety-ppe",
    "name": "Safety & PPE",
    "children": [
      {
        "slug": "first-aid-kits",
        "name": "First aid kits"
      },
      {
        "slug": "fire-extinguishers-blankets",
        "name": "Fire extinguishers & blankets"
      },
      {
        "slug": "safety-signs",
        "name": "Safety signs"
      },
      {
        "slug": "gloves-masks-ppe",
        "name": "Gloves, masks & PPE"
      },
      {
        "slug": "cable-covers-floor-safety",
        "name": "Cable covers & floor safety"
      }
    ]
  },
  {
    "slug": "packaging-mailing",
    "name": "Packaging & Mailing",
    "children": [
      {
        "slug": "cartons-boxes",
        "name": "Cartons & boxes"
      },
      {
        "slug": "packaging-tape",
        "name": "Packaging tape"
      },
      {
        "slug": "bubble-wrap-fillers",
        "name": "Bubble wrap & fillers"
      },
      {
        "slug": "courier-bags",
        "name": "Courier bags"
      },
      {
        "slug": "mailing-envelopes",
        "name": "Mailing envelopes"
      },
      {
        "slug": "stretch-film-strapping",
        "name": "Stretch film & strapping"
      }
    ]
  },
  {
    "slug": "school-training",
    "name": "School & Training",
    "children": [
      {
        "slug": "exercise-books-art",
        "name": "Exercise books & art supplies"
      },
      {
        "slug": "classroom-furniture",
        "name": "Classroom furniture"
      },
      {
        "slug": "teaching-aids",
        "name": "Teaching aids"
      },
      {
        "slug": "exam-registration-materials",
        "name": "Exam & registration materials"
      }
    ]
  }
] as const satisfies readonly CategoryTreeGroup[];
