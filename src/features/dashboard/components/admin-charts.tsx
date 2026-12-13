// Admin dashboard charts, converted as they are from the design SVGs
// (docs/design/screens/admin-dashboard.html and admin-dashboard-mobile.html).
// TODO(dashboard data): these are static placeholders. Draw them from real
// attendance, fee and admission data once those modules exist.

export function AttendanceTrendChart() {
  return (
    <svg
      viewBox="0 0 688 248"
      role="img"
      aria-label="Line chart: average daily attendance by month in 2026. Present ranges from 89.3% in June to 94.8% in October; December so far is 94.2% present and 5.8% absent."
      className="block w-full h-auto overflow-visible"
    >
      <line
        x1="44"
        x2="636"
        y1="220.0"
        y2="220.0"
        strokeWidth="1"
        strokeDasharray="4 4"
        className="stroke-chart-grid"
      />
      <text
        x="36"
        y="224.0"
        textAnchor="end"
        className="font-sans text-xs fill-chart-axis"
      >
        0%
      </text>
      <line
        x1="44"
        x2="636"
        y1="167.5"
        y2="167.5"
        strokeWidth="1"
        strokeDasharray="4 4"
        className="stroke-chart-grid"
      />
      <text
        x="36"
        y="171.5"
        textAnchor="end"
        className="font-sans text-xs fill-chart-axis"
      >
        25%
      </text>
      <line
        x1="44"
        x2="636"
        y1="115.0"
        y2="115.0"
        strokeWidth="1"
        strokeDasharray="4 4"
        className="stroke-chart-grid"
      />
      <text
        x="36"
        y="119.0"
        textAnchor="end"
        className="font-sans text-xs fill-chart-axis"
      >
        50%
      </text>
      <line
        x1="44"
        x2="636"
        y1="62.5"
        y2="62.5"
        strokeWidth="1"
        strokeDasharray="4 4"
        className="stroke-chart-grid"
      />
      <text
        x="36"
        y="66.5"
        textAnchor="end"
        className="font-sans text-xs fill-chart-axis"
      >
        75%
      </text>
      <line
        x1="44"
        x2="636"
        y1="10.0"
        y2="10.0"
        strokeWidth="1"
        strokeDasharray="4 4"
        className="stroke-chart-grid"
      />
      <text
        x="36"
        y="14.0"
        textAnchor="end"
        className="font-sans text-xs fill-chart-axis"
      >
        100%
      </text>
      <text
        x="68.7"
        y="240"
        textAnchor="middle"
        className="font-sans text-xs fill-chart-axis"
      >
        Jan
      </text>
      <text
        x="118.0"
        y="240"
        textAnchor="middle"
        className="font-sans text-xs fill-chart-axis"
      >
        Feb
      </text>
      <text
        x="167.3"
        y="240"
        textAnchor="middle"
        className="font-sans text-xs fill-chart-axis"
      >
        Mar
      </text>
      <text
        x="216.7"
        y="240"
        textAnchor="middle"
        className="font-sans text-xs fill-chart-axis"
      >
        Apr
      </text>
      <text
        x="266.0"
        y="240"
        textAnchor="middle"
        className="font-sans text-xs fill-chart-axis"
      >
        May
      </text>
      <text
        x="315.3"
        y="240"
        textAnchor="middle"
        className="font-sans text-xs fill-chart-axis"
      >
        Jun
      </text>
      <text
        x="364.7"
        y="240"
        textAnchor="middle"
        className="font-sans text-xs fill-chart-axis"
      >
        Jul
      </text>
      <text
        x="414.0"
        y="240"
        textAnchor="middle"
        className="font-sans text-xs fill-chart-axis"
      >
        Aug
      </text>
      <text
        x="463.3"
        y="240"
        textAnchor="middle"
        className="font-sans text-xs fill-chart-axis"
      >
        Sep
      </text>
      <text
        x="512.7"
        y="240"
        textAnchor="middle"
        className="font-sans text-xs fill-chart-axis"
      >
        Oct
      </text>
      <text
        x="562.0"
        y="240"
        textAnchor="middle"
        className="font-sans text-xs fill-chart-axis"
      >
        Nov
      </text>
      <text
        x="611.3"
        y="240"
        textAnchor="middle"
        className="font-sans text-xs fill-chart-axis"
      >
        Dec
      </text>
      <path
        d="M68.7,25.1 L118.0,23.4 L167.3,22.4 L216.7,26.0 L266.0,27.4 L315.3,32.5 L364.7,27.0 L414.0,24.3 L463.3,22.6 L512.7,20.9 L562.0,21.6 L611.3,22.2"
        fill="none"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="stroke-chart-1"
      />
      <circle
        cx="611.3"
        cy="22.2"
        r="4.5"
        strokeWidth="2"
        className="fill-chart-1 stroke-card"
      />
      <text
        x="621.3"
        y="26.2"
        className="font-sans text-xs font-semibold fill-heading"
      >
        94.2%
      </text>
      <path
        d="M68.7,204.9 L118.0,206.6 L167.3,207.6 L216.7,204.0 L266.0,202.6 L315.3,197.5 L364.7,203.0 L414.0,205.7 L463.3,207.4 L512.7,209.1 L562.0,208.4 L611.3,207.8"
        fill="none"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeDasharray="6 4"
        className="stroke-chart-2"
      />
      <circle
        cx="611.3"
        cy="207.8"
        r="4.5"
        strokeWidth="2"
        className="fill-chart-2 stroke-card"
      />
      <text
        x="621.3"
        y="211.8"
        className="font-sans text-xs font-semibold fill-heading"
      >
        5.8%
      </text>
    </svg>
  );
}

export function AttendanceByClassChart() {
  return (
    <svg
      viewBox="0 0 688 248"
      role="img"
      aria-label="Grouped bar chart: students present and absent today in each class. Each class has between 115 and 121 present and between 5 and 9 absent."
      className="block w-full h-auto overflow-visible"
    >
      <line
        x1="40"
        x2="680"
        y1="220.0"
        y2="220.0"
        strokeWidth="1"
        strokeDasharray="4 4"
        className="stroke-chart-grid"
      />
      <text
        x="32"
        y="224.0"
        textAnchor="end"
        className="font-sans text-xs fill-chart-axis"
      >
        0
      </text>
      <line
        x1="40"
        x2="680"
        y1="160.0"
        y2="160.0"
        strokeWidth="1"
        strokeDasharray="4 4"
        className="stroke-chart-grid"
      />
      <text
        x="32"
        y="164.0"
        textAnchor="end"
        className="font-sans text-xs fill-chart-axis"
      >
        40
      </text>
      <line
        x1="40"
        x2="680"
        y1="100.0"
        y2="100.0"
        strokeWidth="1"
        strokeDasharray="4 4"
        className="stroke-chart-grid"
      />
      <text
        x="32"
        y="104.0"
        textAnchor="end"
        className="font-sans text-xs fill-chart-axis"
      >
        80
      </text>
      <line
        x1="40"
        x2="680"
        y1="40.0"
        y2="40.0"
        strokeWidth="1"
        strokeDasharray="4 4"
        className="stroke-chart-grid"
      />
      <text
        x="32"
        y="44.0"
        textAnchor="end"
        className="font-sans text-xs fill-chart-axis"
      >
        120
      </text>
      <path
        d="M53.0,220.0 V46.0 Q53.0,43.0 56.0,43.0 H68.0 Q71.0,43.0 71.0,46.0 V220.0 Z"
        className="fill-chart-1"
      />
      <path
        d="M73.0,220.0 V212.5 Q73.0,209.5 76.0,209.5 H88.0 Q91.0,209.5 91.0,212.5 V220.0 Z"
        className="fill-chart-2"
      />
      <text
        x="72.0"
        y="240"
        textAnchor="middle"
        className="font-sans text-xs fill-chart-axis"
      >
        One
      </text>
      <path
        d="M117.0,220.0 V43.0 Q117.0,40.0 120.0,40.0 H132.0 Q135.0,40.0 135.0,43.0 V220.0 Z"
        className="fill-chart-1"
      />
      <path
        d="M137.0,220.0 V214.0 Q137.0,211.0 140.0,211.0 H152.0 Q155.0,211.0 155.0,214.0 V220.0 Z"
        className="fill-chart-2"
      />
      <text
        x="136.0"
        y="240"
        textAnchor="middle"
        className="font-sans text-xs fill-chart-axis"
      >
        Two
      </text>
      <path
        d="M181.0,220.0 V47.5 Q181.0,44.5 184.0,44.5 H196.0 Q199.0,44.5 199.0,47.5 V220.0 Z"
        className="fill-chart-1"
      />
      <path
        d="M201.0,220.0 V211.0 Q201.0,208.0 204.0,208.0 H216.0 Q219.0,208.0 219.0,211.0 V220.0 Z"
        className="fill-chart-2"
      />
      <text
        x="200.0"
        y="240"
        textAnchor="middle"
        className="font-sans text-xs fill-chart-axis"
      >
        Three
      </text>
      <path
        d="M245.0,220.0 V41.5 Q245.0,38.5 248.0,38.5 H260.0 Q263.0,38.5 263.0,41.5 V220.0 Z"
        className="fill-chart-1"
      />
      <path
        d="M265.0,220.0 V215.5 Q265.0,212.5 268.0,212.5 H280.0 Q283.0,212.5 283.0,215.5 V220.0 Z"
        className="fill-chart-2"
      />
      <text
        x="264.0"
        y="240"
        textAnchor="middle"
        className="font-sans text-xs fill-chart-axis"
      >
        Four
      </text>
      <path
        d="M309.0,220.0 V49.0 Q309.0,46.0 312.0,46.0 H324.0 Q327.0,46.0 327.0,49.0 V220.0 Z"
        className="fill-chart-1"
      />
      <path
        d="M329.0,220.0 V209.5 Q329.0,206.5 332.0,206.5 H344.0 Q347.0,206.5 347.0,209.5 V220.0 Z"
        className="fill-chart-2"
      />
      <text
        x="328.0"
        y="240"
        textAnchor="middle"
        className="font-sans text-xs fill-chart-axis"
      >
        Five
      </text>
      <path
        d="M373.0,220.0 V44.5 Q373.0,41.5 376.0,41.5 H388.0 Q391.0,41.5 391.0,44.5 V220.0 Z"
        className="fill-chart-1"
      />
      <path
        d="M393.0,220.0 V212.5 Q393.0,209.5 396.0,209.5 H408.0 Q411.0,209.5 411.0,212.5 V220.0 Z"
        className="fill-chart-2"
      />
      <text
        x="392.0"
        y="240"
        textAnchor="middle"
        className="font-sans text-xs fill-chart-axis"
      >
        Six
      </text>
      <path
        d="M437.0,220.0 V50.5 Q437.0,47.5 440.0,47.5 H452.0 Q455.0,47.5 455.0,50.5 V220.0 Z"
        className="fill-chart-1"
      />
      <path
        d="M457.0,220.0 V209.5 Q457.0,206.5 460.0,206.5 H472.0 Q475.0,206.5 475.0,209.5 V220.0 Z"
        className="fill-chart-2"
      />
      <text
        x="456.0"
        y="240"
        textAnchor="middle"
        className="font-sans text-xs fill-chart-axis"
      >
        Seven
      </text>
      <path
        d="M501.0,220.0 V46.0 Q501.0,43.0 504.0,43.0 H516.0 Q519.0,43.0 519.0,46.0 V220.0 Z"
        className="fill-chart-1"
      />
      <path
        d="M521.0,220.0 V214.0 Q521.0,211.0 524.0,211.0 H536.0 Q539.0,211.0 539.0,214.0 V220.0 Z"
        className="fill-chart-2"
      />
      <text
        x="520.0"
        y="240"
        textAnchor="middle"
        className="font-sans text-xs fill-chart-axis"
      >
        Eight
      </text>
      <path
        d="M565.0,220.0 V47.5 Q565.0,44.5 568.0,44.5 H580.0 Q583.0,44.5 583.0,47.5 V220.0 Z"
        className="fill-chart-1"
      />
      <path
        d="M585.0,220.0 V211.0 Q585.0,208.0 588.0,208.0 H600.0 Q603.0,208.0 603.0,211.0 V220.0 Z"
        className="fill-chart-2"
      />
      <text
        x="584.0"
        y="240"
        textAnchor="middle"
        className="font-sans text-xs fill-chart-axis"
      >
        Nine
      </text>
      <path
        d="M629.0,220.0 V50.5 Q629.0,47.5 632.0,47.5 H644.0 Q647.0,47.5 647.0,50.5 V220.0 Z"
        className="fill-chart-1"
      />
      <path
        d="M649.0,220.0 V212.5 Q649.0,209.5 652.0,209.5 H664.0 Q667.0,209.5 667.0,212.5 V220.0 Z"
        className="fill-chart-2"
      />
      <text
        x="648.0"
        y="240"
        textAnchor="middle"
        className="font-sans text-xs fill-chart-axis"
      >
        Ten
      </text>
    </svg>
  );
}

export function FeeCollectionDonut() {
  return (
    <svg
      viewBox="0 0 176 176"
      width="176"
      height="176"
      role="img"
      aria-label="Donut chart: of $61,200 billed in December, $48,300 (78.9%) is paid and $12,900 (21.1%) is due."
      className="block flex-none"
    >
      <circle
        cx="88.0"
        cy="88.0"
        r="77.00"
        fill="none"
        strokeWidth="22"
        className="stroke-muted"
      />
      <circle
        cx="88.0"
        cy="88.0"
        r="77.00"
        fill="none"
        strokeWidth="22"
        strokeDasharray="379.83 483.81"
        strokeDashoffset="-0.00"
        transform="rotate(-90 88.0 88.0)"
        className="stroke-chart-1"
      />
      <circle
        cx="88.0"
        cy="88.0"
        r="77.00"
        fill="none"
        strokeWidth="22"
        strokeDasharray="99.98 483.81"
        strokeDashoffset="-381.83"
        transform="rotate(-90 88.0 88.0)"
        className="stroke-chart-2"
      />
      <text
        x="88.0"
        y="90.0"
        textAnchor="middle"
        className="font-display text-2xl font-bold tracking-[-0.01em] fill-heading tabular-nums"
      >
        $61,200
      </text>
      <text
        x="88.0"
        y="110.0"
        textAnchor="middle"
        className="font-sans text-xs fill-chart-axis"
      >
        Billed in Dec
      </text>
    </svg>
  );
}

export function MonthlyFeeChart() {
  return (
    <svg
      viewBox="0 0 504 248"
      role="img"
      aria-label="Bar chart: fees collected each month in 2026, between $52,900 in June and $60,100 in October. December to date is $48,300."
      className="block w-full h-auto overflow-visible"
    >
      <line
        x1="48"
        x2="496"
        y1="220.0"
        y2="220.0"
        strokeWidth="1"
        strokeDasharray="4 4"
        className="stroke-chart-grid"
      />
      <text
        x="40"
        y="224.0"
        textAnchor="end"
        className="font-sans text-xs fill-chart-axis"
      >
        $0
      </text>
      <line
        x1="48"
        x2="496"
        y1="164.0"
        y2="164.0"
        strokeWidth="1"
        strokeDasharray="4 4"
        className="stroke-chart-grid"
      />
      <text
        x="40"
        y="168.0"
        textAnchor="end"
        className="font-sans text-xs fill-chart-axis"
      >
        $20k
      </text>
      <line
        x1="48"
        x2="496"
        y1="108.0"
        y2="108.0"
        strokeWidth="1"
        strokeDasharray="4 4"
        className="stroke-chart-grid"
      />
      <text
        x="40"
        y="112.0"
        textAnchor="end"
        className="font-sans text-xs fill-chart-axis"
      >
        $40k
      </text>
      <line
        x1="48"
        x2="496"
        y1="52.0"
        y2="52.0"
        strokeWidth="1"
        strokeDasharray="4 4"
        className="stroke-chart-grid"
      />
      <text
        x="40"
        y="56.0"
        textAnchor="end"
        className="font-sans text-xs fill-chart-axis"
      >
        $60k
      </text>
      <path
        d="M55.7,220.0 V65.0 Q55.7,61.0 59.7,61.0 H73.7 Q77.7,61.0 77.7,65.0 V220.0 Z"
        className="fill-chart-1"
      />
      <text
        x="66.7"
        y="240"
        textAnchor="middle"
        className="font-sans text-xs fill-chart-axis"
      >
        Jan
      </text>
      <path
        d="M93.0,220.0 V61.0 Q93.0,57.0 97.0,57.0 H111.0 Q115.0,57.0 115.0,61.0 V220.0 Z"
        className="fill-chart-1"
      />
      <text
        x="104.0"
        y="240"
        textAnchor="middle"
        className="font-sans text-xs fill-chart-axis"
      >
        Feb
      </text>
      <path
        d="M130.3,220.0 V63.3 Q130.3,59.3 134.3,59.3 H148.3 Q152.3,59.3 152.3,63.3 V220.0 Z"
        className="fill-chart-1"
      />
      <text
        x="141.3"
        y="240"
        textAnchor="middle"
        className="font-sans text-xs fill-chart-axis"
      >
        Mar
      </text>
      <path
        d="M167.7,220.0 V58.5 Q167.7,54.5 171.7,54.5 H185.7 Q189.7,54.5 189.7,58.5 V220.0 Z"
        className="fill-chart-1"
      />
      <text
        x="178.7"
        y="240"
        textAnchor="middle"
        className="font-sans text-xs fill-chart-axis"
      >
        Apr
      </text>
      <path
        d="M205.0,220.0 V68.3 Q205.0,64.3 209.0,64.3 H223.0 Q227.0,64.3 227.0,68.3 V220.0 Z"
        className="fill-chart-1"
      />
      <text
        x="216.0"
        y="240"
        textAnchor="middle"
        className="font-sans text-xs fill-chart-axis"
      >
        May
      </text>
      <path
        d="M242.3,220.0 V75.9 Q242.3,71.9 246.3,71.9 H260.3 Q264.3,71.9 264.3,75.9 V220.0 Z"
        className="fill-chart-1"
      />
      <text
        x="253.3"
        y="240"
        textAnchor="middle"
        className="font-sans text-xs fill-chart-axis"
      >
        Jun
      </text>
      <path
        d="M279.7,220.0 V72.0 Q279.7,68.0 283.7,68.0 H297.7 Q301.7,68.0 301.7,72.0 V220.0 Z"
        className="fill-chart-1"
      />
      <text
        x="290.7"
        y="240"
        textAnchor="middle"
        className="font-sans text-xs fill-chart-axis"
      >
        Jul
      </text>
      <path
        d="M317.0,220.0 V59.6 Q317.0,55.6 321.0,55.6 H335.0 Q339.0,55.6 339.0,59.6 V220.0 Z"
        className="fill-chart-1"
      />
      <text
        x="328.0"
        y="240"
        textAnchor="middle"
        className="font-sans text-xs fill-chart-axis"
      >
        Aug
      </text>
      <path
        d="M354.3,220.0 V56.6 Q354.3,52.6 358.3,52.6 H372.3 Q376.3,52.6 376.3,56.6 V220.0 Z"
        className="fill-chart-1"
      />
      <text
        x="365.3"
        y="240"
        textAnchor="middle"
        className="font-sans text-xs fill-chart-axis"
      >
        Sep
      </text>
      <path
        d="M391.7,220.0 V55.7 Q391.7,51.7 395.7,51.7 H409.7 Q413.7,51.7 413.7,55.7 V220.0 Z"
        className="fill-chart-1"
      />
      <text
        x="402.7"
        y="240"
        textAnchor="middle"
        className="font-sans text-xs fill-chart-axis"
      >
        Oct
      </text>
      <path
        d="M429.0,220.0 V59.1 Q429.0,55.1 433.0,55.1 H447.0 Q451.0,55.1 451.0,59.1 V220.0 Z"
        className="fill-chart-1"
      />
      <text
        x="440.0"
        y="240"
        textAnchor="middle"
        className="font-sans text-xs fill-chart-axis"
      >
        Nov
      </text>
      <path
        d="M466.3,220.0 V88.8 Q466.3,84.8 470.3,84.8 H484.3 Q488.3,84.8 488.3,88.8 V220.0 Z"
        className="fill-chart-1"
      />
      <text
        x="477.3"
        y="240"
        textAnchor="middle"
        className="font-sans text-xs fill-chart-axis"
      >
        Dec
      </text>
      <text
        x="477.3"
        y="76.8"
        textAnchor="middle"
        className="font-sans text-xs font-semibold fill-heading"
      >
        $48.3k
      </text>
    </svg>
  );
}

export function EnrollmentChart() {
  return (
    <svg
      viewBox="0 0 504 248"
      role="img"
      aria-label="Area chart: new students admitted each month in 2026. 142 joined in January, falling to between 3 and 31 a month from March onwards."
      className="block w-full h-auto overflow-visible"
    >
      <line
        x1="40"
        x2="492"
        y1="220.0"
        y2="220.0"
        strokeWidth="1"
        strokeDasharray="4 4"
        className="stroke-chart-grid"
      />
      <text
        x="32"
        y="224.0"
        textAnchor="end"
        className="font-sans text-xs fill-chart-axis"
      >
        0
      </text>
      <line
        x1="40"
        x2="492"
        y1="171.0"
        y2="171.0"
        strokeWidth="1"
        strokeDasharray="4 4"
        className="stroke-chart-grid"
      />
      <text
        x="32"
        y="175.0"
        textAnchor="end"
        className="font-sans text-xs fill-chart-axis"
      >
        40
      </text>
      <line
        x1="40"
        x2="492"
        y1="122.0"
        y2="122.0"
        strokeWidth="1"
        strokeDasharray="4 4"
        className="stroke-chart-grid"
      />
      <text
        x="32"
        y="126.0"
        textAnchor="end"
        className="font-sans text-xs fill-chart-axis"
      >
        80
      </text>
      <line
        x1="40"
        x2="492"
        y1="73.0"
        y2="73.0"
        strokeWidth="1"
        strokeDasharray="4 4"
        className="stroke-chart-grid"
      />
      <text
        x="32"
        y="77.0"
        textAnchor="end"
        className="font-sans text-xs fill-chart-axis"
      >
        120
      </text>
      <line
        x1="40"
        x2="492"
        y1="24.0"
        y2="24.0"
        strokeWidth="1"
        strokeDasharray="4 4"
        className="stroke-chart-grid"
      />
      <text
        x="32"
        y="28.0"
        textAnchor="end"
        className="font-sans text-xs fill-chart-axis"
      >
        160
      </text>
      <path
        d="M58.8,46.1 C71.4,80.3 83.9,126.3 96.5,148.9 C109.1,171.6 121.6,173.9 134.2,182.0 C146.7,190.2 159.3,194.1 171.8,197.9 C184.4,201.8 196.9,203.5 209.5,205.3 C222.1,207.1 234.6,209.0 247.2,209.0 C259.7,209.0 272.3,194.3 284.8,194.3 C297.4,194.3 309.9,200.2 322.5,202.8 C335.1,205.5 347.6,208.6 360.2,210.2 C372.7,211.8 385.3,211.8 397.8,212.7 C410.4,213.5 422.9,214.5 435.5,215.1 C448.1,215.7 460.6,215.9 473.2,216.3 L473.2,220.0 L58.8,220.0 Z"
        fillOpacity="0.16"
        className="fill-chart-1"
      />
      <path
        d="M58.8,46.1 C71.4,80.3 83.9,126.3 96.5,148.9 C109.1,171.6 121.6,173.9 134.2,182.0 C146.7,190.2 159.3,194.1 171.8,197.9 C184.4,201.8 196.9,203.5 209.5,205.3 C222.1,207.1 234.6,209.0 247.2,209.0 C259.7,209.0 272.3,194.3 284.8,194.3 C297.4,194.3 309.9,200.2 322.5,202.8 C335.1,205.5 347.6,208.6 360.2,210.2 C372.7,211.8 385.3,211.8 397.8,212.7 C410.4,213.5 422.9,214.5 435.5,215.1 C448.1,215.7 460.6,215.9 473.2,216.3"
        fill="none"
        strokeWidth="2"
        strokeLinecap="round"
        className="stroke-chart-1"
      />
      <text
        x="58.8"
        y="240"
        textAnchor="middle"
        className="font-sans text-xs fill-chart-axis"
      >
        Jan
      </text>
      <text
        x="96.5"
        y="240"
        textAnchor="middle"
        className="font-sans text-xs fill-chart-axis"
      >
        Feb
      </text>
      <text
        x="134.2"
        y="240"
        textAnchor="middle"
        className="font-sans text-xs fill-chart-axis"
      >
        Mar
      </text>
      <text
        x="171.8"
        y="240"
        textAnchor="middle"
        className="font-sans text-xs fill-chart-axis"
      >
        Apr
      </text>
      <text
        x="209.5"
        y="240"
        textAnchor="middle"
        className="font-sans text-xs fill-chart-axis"
      >
        May
      </text>
      <text
        x="247.2"
        y="240"
        textAnchor="middle"
        className="font-sans text-xs fill-chart-axis"
      >
        Jun
      </text>
      <text
        x="284.8"
        y="240"
        textAnchor="middle"
        className="font-sans text-xs fill-chart-axis"
      >
        Jul
      </text>
      <text
        x="322.5"
        y="240"
        textAnchor="middle"
        className="font-sans text-xs fill-chart-axis"
      >
        Aug
      </text>
      <text
        x="360.2"
        y="240"
        textAnchor="middle"
        className="font-sans text-xs fill-chart-axis"
      >
        Sep
      </text>
      <text
        x="397.8"
        y="240"
        textAnchor="middle"
        className="font-sans text-xs fill-chart-axis"
      >
        Oct
      </text>
      <text
        x="435.5"
        y="240"
        textAnchor="middle"
        className="font-sans text-xs fill-chart-axis"
      >
        Nov
      </text>
      <text
        x="473.2"
        y="240"
        textAnchor="middle"
        className="font-sans text-xs fill-chart-axis"
      >
        Dec
      </text>
      <circle
        cx="58.8"
        cy="46.1"
        r="4.5"
        strokeWidth="2"
        className="fill-chart-1 stroke-card"
      />
      <text
        x="68.8"
        y="50.1"
        className="font-sans text-xs font-semibold fill-heading"
      >
        142 in Jan
      </text>
    </svg>
  );
}

export function AttendanceByClassChartMobile() {
  return (
    <svg
      viewBox="0 0 324 284"
      role="img"
      aria-label="Grouped bar chart: students present and absent today in each class, One to Ten. Each class has between 115 and 121 present and between 5 and 9 absent."
      className="block w-full h-auto overflow-visible"
    >
      <line
        x1="48.0"
        x2="48.0"
        y1="0"
        y2="260"
        strokeWidth="1"
        strokeDasharray="4 4"
        className="stroke-chart-grid"
      />
      <text
        x="48.0"
        y="278"
        textAnchor="middle"
        className="font-sans text-xs fill-chart-axis"
      >
        0
      </text>
      <line
        x1="123.4"
        x2="123.4"
        y1="0"
        y2="260"
        strokeWidth="1"
        strokeDasharray="4 4"
        className="stroke-chart-grid"
      />
      <text
        x="123.4"
        y="278"
        textAnchor="middle"
        className="font-sans text-xs fill-chart-axis"
      >
        40
      </text>
      <line
        x1="198.9"
        x2="198.9"
        y1="0"
        y2="260"
        strokeWidth="1"
        strokeDasharray="4 4"
        className="stroke-chart-grid"
      />
      <text
        x="198.9"
        y="278"
        textAnchor="middle"
        className="font-sans text-xs fill-chart-axis"
      >
        80
      </text>
      <line
        x1="274.3"
        x2="274.3"
        y1="0"
        y2="260"
        strokeWidth="1"
        strokeDasharray="4 4"
        className="stroke-chart-grid"
      />
      <text
        x="274.3"
        y="278"
        textAnchor="middle"
        className="font-sans text-xs fill-chart-axis"
      >
        120
      </text>
      <text
        x="40"
        y="17.0"
        textAnchor="end"
        className="font-sans text-xs fill-chart-axis"
      >
        One
      </text>
      <path
        d="M48,3.0 H267.5 Q270.5,3.0 270.5,6.0 V9.0 Q270.5,12.0 267.5,12.0 H48 Z"
        className="fill-chart-1"
      />
      <path
        d="M48,14.0 H58.2 Q61.2,14.0 61.2,17.0 V20.0 Q61.2,23.0 58.2,23.0 H48 Z"
        className="fill-chart-2"
      />
      <text
        x="40"
        y="43.0"
        textAnchor="end"
        className="font-sans text-xs fill-chart-axis"
      >
        Two
      </text>
      <path
        d="M48,29.0 H271.3 Q274.3,29.0 274.3,32.0 V35.0 Q274.3,38.0 271.3,38.0 H48 Z"
        className="fill-chart-1"
      />
      <path
        d="M48,40.0 H56.3 Q59.3,40.0 59.3,43.0 V46.0 Q59.3,49.0 56.3,49.0 H48 Z"
        className="fill-chart-2"
      />
      <text
        x="40"
        y="69.0"
        textAnchor="end"
        className="font-sans text-xs fill-chart-axis"
      >
        Three
      </text>
      <path
        d="M48,55.0 H265.6 Q268.6,55.0 268.6,58.0 V61.0 Q268.6,64.0 265.6,64.0 H48 Z"
        className="fill-chart-1"
      />
      <path
        d="M48,66.0 H60.1 Q63.1,66.0 63.1,69.0 V72.0 Q63.1,75.0 60.1,75.0 H48 Z"
        className="fill-chart-2"
      />
      <text
        x="40"
        y="95.0"
        textAnchor="end"
        className="font-sans text-xs fill-chart-axis"
      >
        Four
      </text>
      <path
        d="M48,81.0 H273.2 Q276.2,81.0 276.2,84.0 V87.0 Q276.2,90.0 273.2,90.0 H48 Z"
        className="fill-chart-1"
      />
      <path
        d="M48,92.0 H54.4 Q57.4,92.0 57.4,95.0 V98.0 Q57.4,101.0 54.4,101.0 H48 Z"
        className="fill-chart-2"
      />
      <text
        x="40"
        y="121.0"
        textAnchor="end"
        className="font-sans text-xs fill-chart-axis"
      >
        Five
      </text>
      <path
        d="M48,107.0 H263.7 Q266.7,107.0 266.7,110.0 V113.0 Q266.7,116.0 263.7,116.0 H48 Z"
        className="fill-chart-1"
      />
      <path
        d="M48,118.0 H62.0 Q65.0,118.0 65.0,121.0 V124.0 Q65.0,127.0 62.0,127.0 H48 Z"
        className="fill-chart-2"
      />
      <text
        x="40"
        y="147.0"
        textAnchor="end"
        className="font-sans text-xs fill-chart-axis"
      >
        Six
      </text>
      <path
        d="M48,133.0 H269.4 Q272.4,133.0 272.4,136.0 V139.0 Q272.4,142.0 269.4,142.0 H48 Z"
        className="fill-chart-1"
      />
      <path
        d="M48,144.0 H58.2 Q61.2,144.0 61.2,147.0 V150.0 Q61.2,153.0 58.2,153.0 H48 Z"
        className="fill-chart-2"
      />
      <text
        x="40"
        y="173.0"
        textAnchor="end"
        className="font-sans text-xs fill-chart-axis"
      >
        Seven
      </text>
      <path
        d="M48,159.0 H261.9 Q264.9,159.0 264.9,162.0 V165.0 Q264.9,168.0 261.9,168.0 H48 Z"
        className="fill-chart-1"
      />
      <path
        d="M48,170.0 H62.0 Q65.0,170.0 65.0,173.0 V176.0 Q65.0,179.0 62.0,179.0 H48 Z"
        className="fill-chart-2"
      />
      <text
        x="40"
        y="199.0"
        textAnchor="end"
        className="font-sans text-xs fill-chart-axis"
      >
        Eight
      </text>
      <path
        d="M48,185.0 H267.5 Q270.5,185.0 270.5,188.0 V191.0 Q270.5,194.0 267.5,194.0 H48 Z"
        className="fill-chart-1"
      />
      <path
        d="M48,196.0 H56.3 Q59.3,196.0 59.3,199.0 V202.0 Q59.3,205.0 56.3,205.0 H48 Z"
        className="fill-chart-2"
      />
      <text
        x="40"
        y="225.0"
        textAnchor="end"
        className="font-sans text-xs fill-chart-axis"
      >
        Nine
      </text>
      <path
        d="M48,211.0 H265.6 Q268.6,211.0 268.6,214.0 V217.0 Q268.6,220.0 265.6,220.0 H48 Z"
        className="fill-chart-1"
      />
      <path
        d="M48,222.0 H60.1 Q63.1,222.0 63.1,225.0 V228.0 Q63.1,231.0 60.1,231.0 H48 Z"
        className="fill-chart-2"
      />
      <text
        x="40"
        y="251.0"
        textAnchor="end"
        className="font-sans text-xs fill-chart-axis"
      >
        Ten
      </text>
      <path
        d="M48,237.0 H261.9 Q264.9,237.0 264.9,240.0 V243.0 Q264.9,246.0 261.9,246.0 H48 Z"
        className="fill-chart-1"
      />
      <path
        d="M48,248.0 H58.2 Q61.2,248.0 61.2,251.0 V254.0 Q61.2,257.0 58.2,257.0 H48 Z"
        className="fill-chart-2"
      />
    </svg>
  );
}

export function FeeCollectionDonutMobile() {
  return (
    <svg
      viewBox="0 0 160 160"
      width="160"
      height="160"
      role="img"
      aria-label="Donut chart: of $61,200 billed in December, $48,300 (78.9%) is paid and $12,900 (21.1%) is due."
      className="block flex-none"
    >
      <circle
        cx="80.0"
        cy="80.0"
        r="69.00"
        fill="none"
        strokeWidth="22"
        className="stroke-muted"
      />
      <circle
        cx="80.0"
        cy="80.0"
        r="69.00"
        fill="none"
        strokeWidth="22"
        strokeDasharray="340.16 433.54"
        strokeDashoffset="-0.00"
        transform="rotate(-90 80.0 80.0)"
        className="stroke-chart-1"
      />
      <circle
        cx="80.0"
        cy="80.0"
        r="69.00"
        fill="none"
        strokeWidth="22"
        strokeDasharray="89.38 433.54"
        strokeDashoffset="-342.16"
        transform="rotate(-90 80.0 80.0)"
        className="stroke-chart-2"
      />
      <text
        x="80.0"
        y="82.0"
        textAnchor="middle"
        className="font-display text-2xl font-bold tracking-[-0.01em] fill-heading tabular-nums"
      >
        $61,200
      </text>
      <text
        x="80.0"
        y="102.0"
        textAnchor="middle"
        className="font-sans text-xs fill-chart-axis"
      >
        Billed in Dec
      </text>
    </svg>
  );
}

export function AttendanceTrendChartMobile() {
  return (
    <svg
      viewBox="0 0 324 200"
      role="img"
      aria-label="Line chart: average daily attendance by month in 2026, 89.3% to 94.8% present. December so far is 94.2% present and 5.8% absent."
      className="block w-full h-auto overflow-visible"
    >
      <line
        x1="40"
        x2="280"
        y1="172.0"
        y2="172.0"
        strokeWidth="1"
        strokeDasharray="4 4"
        className="stroke-chart-grid"
      />
      <text
        x="32"
        y="176.0"
        textAnchor="end"
        className="font-sans text-xs fill-chart-axis"
      >
        0%
      </text>
      <line
        x1="40"
        x2="280"
        y1="131.5"
        y2="131.5"
        strokeWidth="1"
        strokeDasharray="4 4"
        className="stroke-chart-grid"
      />
      <text
        x="32"
        y="135.5"
        textAnchor="end"
        className="font-sans text-xs fill-chart-axis"
      >
        25%
      </text>
      <line
        x1="40"
        x2="280"
        y1="91.0"
        y2="91.0"
        strokeWidth="1"
        strokeDasharray="4 4"
        className="stroke-chart-grid"
      />
      <text
        x="32"
        y="95.0"
        textAnchor="end"
        className="font-sans text-xs fill-chart-axis"
      >
        50%
      </text>
      <line
        x1="40"
        x2="280"
        y1="50.5"
        y2="50.5"
        strokeWidth="1"
        strokeDasharray="4 4"
        className="stroke-chart-grid"
      />
      <text
        x="32"
        y="54.5"
        textAnchor="end"
        className="font-sans text-xs fill-chart-axis"
      >
        75%
      </text>
      <line
        x1="40"
        x2="280"
        y1="10.0"
        y2="10.0"
        strokeWidth="1"
        strokeDasharray="4 4"
        className="stroke-chart-grid"
      />
      <text
        x="32"
        y="14.0"
        textAnchor="end"
        className="font-sans text-xs fill-chart-axis"
      >
        100%
      </text>
      <text
        x="50.0"
        y="192"
        textAnchor="middle"
        className="font-sans text-xs fill-chart-axis"
      >
        Jan
      </text>
      <text
        x="110.0"
        y="192"
        textAnchor="middle"
        className="font-sans text-xs fill-chart-axis"
      >
        Apr
      </text>
      <text
        x="170.0"
        y="192"
        textAnchor="middle"
        className="font-sans text-xs fill-chart-axis"
      >
        Jul
      </text>
      <text
        x="230.0"
        y="192"
        textAnchor="middle"
        className="font-sans text-xs fill-chart-axis"
      >
        Oct
      </text>
      <text
        x="270.0"
        y="192"
        textAnchor="middle"
        className="font-sans text-xs fill-chart-axis"
      >
        Dec
      </text>
      <path
        d="M50.0,21.7 L70.0,20.4 L90.0,19.6 L110.0,22.3 L130.0,23.4 L150.0,27.3 L170.0,23.1 L190.0,21.0 L210.0,19.7 L230.0,18.4 L250.0,18.9 L270.0,19.4"
        fill="none"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="stroke-chart-1"
      />
      <circle
        cx="270.0"
        cy="19.4"
        r="4.5"
        strokeWidth="2"
        className="fill-chart-1 stroke-card"
      />
      <text
        x="280.0"
        y="23.4"
        className="font-sans text-xs font-semibold fill-heading"
      >
        94.2%
      </text>
      <path
        d="M50.0,160.3 L70.0,161.6 L90.0,162.4 L110.0,159.7 L130.0,158.6 L150.0,154.7 L170.0,158.9 L190.0,161.0 L210.0,162.3 L230.0,163.6 L250.0,163.1 L270.0,162.6"
        fill="none"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeDasharray="6 4"
        className="stroke-chart-2"
      />
      <circle
        cx="270.0"
        cy="162.6"
        r="4.5"
        strokeWidth="2"
        className="fill-chart-2 stroke-card"
      />
      <text
        x="280.0"
        y="166.6"
        className="font-sans text-xs font-semibold fill-heading"
      >
        5.8%
      </text>
    </svg>
  );
}

export function MonthlyFeeChartMobile() {
  return (
    <svg
      viewBox="0 0 324 200"
      role="img"
      aria-label="Bar chart: fees collected each month in 2026, $52,900 to $60,100. December to date is $48,300."
      className="block w-full h-auto overflow-visible"
    >
      <line
        x1="44"
        x2="320"
        y1="172.0"
        y2="172.0"
        strokeWidth="1"
        strokeDasharray="4 4"
        className="stroke-chart-grid"
      />
      <text
        x="36"
        y="176.0"
        textAnchor="end"
        className="font-sans text-xs fill-chart-axis"
      >
        $0
      </text>
      <line
        x1="44"
        x2="320"
        y1="129.7"
        y2="129.7"
        strokeWidth="1"
        strokeDasharray="4 4"
        className="stroke-chart-grid"
      />
      <text
        x="36"
        y="133.7"
        textAnchor="end"
        className="font-sans text-xs fill-chart-axis"
      >
        $20k
      </text>
      <line
        x1="44"
        x2="320"
        y1="87.4"
        y2="87.4"
        strokeWidth="1"
        strokeDasharray="4 4"
        className="stroke-chart-grid"
      />
      <text
        x="36"
        y="91.4"
        textAnchor="end"
        className="font-sans text-xs fill-chart-axis"
      >
        $40k
      </text>
      <line
        x1="44"
        x2="320"
        y1="45.1"
        y2="45.1"
        strokeWidth="1"
        strokeDasharray="4 4"
        className="stroke-chart-grid"
      />
      <text
        x="36"
        y="49.1"
        textAnchor="end"
        className="font-sans text-xs fill-chart-axis"
      >
        $60k
      </text>
      <path
        d="M48.5,172.0 V55.9 Q48.5,51.9 52.5,51.9 H58.5 Q62.5,51.9 62.5,55.9 V172.0 Z"
        className="fill-chart-1"
      />
      <text
        x="55.5"
        y="192"
        textAnchor="middle"
        className="font-sans text-xs fill-chart-axis"
      >
        J
      </text>
      <path
        d="M71.5,172.0 V52.9 Q71.5,48.9 75.5,48.9 H81.5 Q85.5,48.9 85.5,52.9 V172.0 Z"
        className="fill-chart-1"
      />
      <text
        x="78.5"
        y="192"
        textAnchor="middle"
        className="font-sans text-xs fill-chart-axis"
      >
        F
      </text>
      <path
        d="M94.5,172.0 V54.6 Q94.5,50.6 98.5,50.6 H104.5 Q108.5,50.6 108.5,54.6 V172.0 Z"
        className="fill-chart-1"
      />
      <text
        x="101.5"
        y="192"
        textAnchor="middle"
        className="font-sans text-xs fill-chart-axis"
      >
        M
      </text>
      <path
        d="M117.5,172.0 V51.0 Q117.5,47.0 121.5,47.0 H127.5 Q131.5,47.0 131.5,51.0 V172.0 Z"
        className="fill-chart-1"
      />
      <text
        x="124.5"
        y="192"
        textAnchor="middle"
        className="font-sans text-xs fill-chart-axis"
      >
        A
      </text>
      <path
        d="M140.5,172.0 V58.4 Q140.5,54.4 144.5,54.4 H150.5 Q154.5,54.4 154.5,58.4 V172.0 Z"
        className="fill-chart-1"
      />
      <text
        x="147.5"
        y="192"
        textAnchor="middle"
        className="font-sans text-xs fill-chart-axis"
      >
        M
      </text>
      <path
        d="M163.5,172.0 V64.2 Q163.5,60.2 167.5,60.2 H173.5 Q177.5,60.2 177.5,64.2 V172.0 Z"
        className="fill-chart-1"
      />
      <text
        x="170.5"
        y="192"
        textAnchor="middle"
        className="font-sans text-xs fill-chart-axis"
      >
        J
      </text>
      <path
        d="M186.5,172.0 V61.2 Q186.5,57.2 190.5,57.2 H196.5 Q200.5,57.2 200.5,61.2 V172.0 Z"
        className="fill-chart-1"
      />
      <text
        x="193.5"
        y="192"
        textAnchor="middle"
        className="font-sans text-xs fill-chart-axis"
      >
        J
      </text>
      <path
        d="M209.5,172.0 V51.9 Q209.5,47.9 213.5,47.9 H219.5 Q223.5,47.9 223.5,51.9 V172.0 Z"
        className="fill-chart-1"
      />
      <text
        x="216.5"
        y="192"
        textAnchor="middle"
        className="font-sans text-xs fill-chart-axis"
      >
        A
      </text>
      <path
        d="M232.5,172.0 V49.6 Q232.5,45.6 236.5,45.6 H242.5 Q246.5,45.6 246.5,49.6 V172.0 Z"
        className="fill-chart-1"
      />
      <text
        x="239.5"
        y="192"
        textAnchor="middle"
        className="font-sans text-xs fill-chart-axis"
      >
        S
      </text>
      <path
        d="M255.5,172.0 V48.9 Q255.5,44.9 259.5,44.9 H265.5 Q269.5,44.9 269.5,48.9 V172.0 Z"
        className="fill-chart-1"
      />
      <text
        x="262.5"
        y="192"
        textAnchor="middle"
        className="font-sans text-xs fill-chart-axis"
      >
        O
      </text>
      <path
        d="M278.5,172.0 V51.5 Q278.5,47.5 282.5,47.5 H288.5 Q292.5,47.5 292.5,51.5 V172.0 Z"
        className="fill-chart-1"
      />
      <text
        x="285.5"
        y="192"
        textAnchor="middle"
        className="font-sans text-xs fill-chart-axis"
      >
        N
      </text>
      <path
        d="M301.5,172.0 V73.9 Q301.5,69.9 305.5,69.9 H311.5 Q315.5,69.9 315.5,73.9 V172.0 Z"
        className="fill-chart-1"
      />
      <text
        x="308.5"
        y="192"
        textAnchor="middle"
        className="font-sans text-xs fill-chart-axis"
      >
        D
      </text>
    </svg>
  );
}

export function EnrollmentChartMobile() {
  return (
    <svg
      viewBox="0 0 324 200"
      role="img"
      aria-label="Area chart: new students admitted each month in 2026. 142 joined in January, then 3 to 58 a month."
      className="block w-full h-auto overflow-visible"
    >
      <line
        x1="36"
        x2="316"
        y1="172.0"
        y2="172.0"
        strokeWidth="1"
        strokeDasharray="4 4"
        className="stroke-chart-grid"
      />
      <text
        x="28"
        y="176.0"
        textAnchor="end"
        className="font-sans text-xs fill-chart-axis"
      >
        0
      </text>
      <line
        x1="36"
        x2="316"
        y1="135.0"
        y2="135.0"
        strokeWidth="1"
        strokeDasharray="4 4"
        className="stroke-chart-grid"
      />
      <text
        x="28"
        y="139.0"
        textAnchor="end"
        className="font-sans text-xs fill-chart-axis"
      >
        40
      </text>
      <line
        x1="36"
        x2="316"
        y1="98.0"
        y2="98.0"
        strokeWidth="1"
        strokeDasharray="4 4"
        className="stroke-chart-grid"
      />
      <text
        x="28"
        y="102.0"
        textAnchor="end"
        className="font-sans text-xs fill-chart-axis"
      >
        80
      </text>
      <line
        x1="36"
        x2="316"
        y1="61.0"
        y2="61.0"
        strokeWidth="1"
        strokeDasharray="4 4"
        className="stroke-chart-grid"
      />
      <text
        x="28"
        y="65.0"
        textAnchor="end"
        className="font-sans text-xs fill-chart-axis"
      >
        120
      </text>
      <line
        x1="36"
        x2="316"
        y1="24.0"
        y2="24.0"
        strokeWidth="1"
        strokeDasharray="4 4"
        className="stroke-chart-grid"
      />
      <text
        x="28"
        y="28.0"
        textAnchor="end"
        className="font-sans text-xs fill-chart-axis"
      >
        160
      </text>
      <path
        d="M47.7,40.7 C55.4,66.5 63.2,101.2 71.0,118.3 C78.8,135.5 86.6,137.2 94.3,143.3 C102.1,149.5 109.9,152.4 117.7,155.3 C125.4,158.3 133.2,159.5 141.0,160.9 C148.8,162.3 156.6,163.7 164.3,163.7 C172.1,163.7 179.9,152.6 187.7,152.6 C195.4,152.6 203.2,157.0 211.0,159.1 C218.8,161.1 226.6,163.4 234.3,164.6 C242.1,165.8 249.9,165.8 257.7,166.4 C265.4,167.1 273.2,167.8 281.0,168.3 C288.8,168.8 296.6,168.9 304.3,169.2 L304.3,172.0 L47.7,172.0 Z"
        fillOpacity="0.16"
        className="fill-chart-1"
      />
      <path
        d="M47.7,40.7 C55.4,66.5 63.2,101.2 71.0,118.3 C78.8,135.5 86.6,137.2 94.3,143.3 C102.1,149.5 109.9,152.4 117.7,155.3 C125.4,158.3 133.2,159.5 141.0,160.9 C148.8,162.3 156.6,163.7 164.3,163.7 C172.1,163.7 179.9,152.6 187.7,152.6 C195.4,152.6 203.2,157.0 211.0,159.1 C218.8,161.1 226.6,163.4 234.3,164.6 C242.1,165.8 249.9,165.8 257.7,166.4 C265.4,167.1 273.2,167.8 281.0,168.3 C288.8,168.8 296.6,168.9 304.3,169.2"
        fill="none"
        strokeWidth="2"
        strokeLinecap="round"
        className="stroke-chart-1"
      />
      <text
        x="47.7"
        y="192"
        textAnchor="middle"
        className="font-sans text-xs fill-chart-axis"
      >
        J
      </text>
      <text
        x="71.0"
        y="192"
        textAnchor="middle"
        className="font-sans text-xs fill-chart-axis"
      >
        F
      </text>
      <text
        x="94.3"
        y="192"
        textAnchor="middle"
        className="font-sans text-xs fill-chart-axis"
      >
        M
      </text>
      <text
        x="117.7"
        y="192"
        textAnchor="middle"
        className="font-sans text-xs fill-chart-axis"
      >
        A
      </text>
      <text
        x="141.0"
        y="192"
        textAnchor="middle"
        className="font-sans text-xs fill-chart-axis"
      >
        M
      </text>
      <text
        x="164.3"
        y="192"
        textAnchor="middle"
        className="font-sans text-xs fill-chart-axis"
      >
        J
      </text>
      <text
        x="187.7"
        y="192"
        textAnchor="middle"
        className="font-sans text-xs fill-chart-axis"
      >
        J
      </text>
      <text
        x="211.0"
        y="192"
        textAnchor="middle"
        className="font-sans text-xs fill-chart-axis"
      >
        A
      </text>
      <text
        x="234.3"
        y="192"
        textAnchor="middle"
        className="font-sans text-xs fill-chart-axis"
      >
        S
      </text>
      <text
        x="257.7"
        y="192"
        textAnchor="middle"
        className="font-sans text-xs fill-chart-axis"
      >
        O
      </text>
      <text
        x="281.0"
        y="192"
        textAnchor="middle"
        className="font-sans text-xs fill-chart-axis"
      >
        N
      </text>
      <text
        x="304.3"
        y="192"
        textAnchor="middle"
        className="font-sans text-xs fill-chart-axis"
      >
        D
      </text>
      <circle
        cx="47.7"
        cy="40.7"
        r="4.5"
        strokeWidth="2"
        className="fill-chart-1 stroke-card"
      />
      <text
        x="57.7"
        y="44.7"
        className="font-sans text-xs font-semibold fill-heading"
      >
        142 in Jan
      </text>
    </svg>
  );
}
