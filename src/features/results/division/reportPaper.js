export default `
@page {
  size: A4 portrait;
  margin: 12mm;
}
* {
  box-sizing: border-box;
}
body {
  margin: 0;
  color: #142e44;
  font:
    10pt/1.35 system-ui,
    sans-serif;
  font-variant-numeric: tabular-nums;
  overflow-wrap: anywhere;
}
article {
  border-top: 3mm solid var(--primary);
  print-color-adjust: exact;
}
article + article {
  break-before: page;
}
header {
  text-align: center;
  border-bottom: 1mm solid var(--accent);
  padding: 4mm 0;
}
h1,
h2,
p {
  margin: 1mm 0;
}
h1 {
  font-size: 17pt;
}
h2 {
  font-size: 13pt;
}
small {
  display: block;
  color: #43566a;
  font-weight: 400;
}
strong {
  font-size: 12pt;
}
section,
aside,
footer {
  display: flex;
  justify-content: space-between;
  gap: 3mm;
  flex-wrap: wrap;
  margin: 4mm 0;
}
aside {
  background: #edf4f8;
  padding: 3mm;
  border-left: 1mm solid var(--primary);
}
table {
  border-collapse: collapse;
  width: 100%;
  font-size: 9pt;
}
th,
td {
  border-bottom: 1px solid #c2ced9;
  text-align: left;
  padding: 1.8mm;
}
th:first-child,
td:last-child {
  width: 31%;
}
thead {
  background: #edf4f8;
}
aside,
tr,
section,
footer div {
  break-inside: avoid;
}
footer div {
  border-top: 1px solid #425367;
  min-width: 38mm;
  padding-top: 1mm;
  margin-top: 9mm;
}
.old {
  border: 1px solid;
  padding: 2mm;
  text-align: center;
  font-weight: 700;
}
@media screen {
  body {
    background: #e7edf3;
  }
  article {
    width: 210mm;
    padding: 10mm 12mm;
    min-height: 297mm;
    background: white;
    margin: auto;
    box-shadow: 0 6px 20px #15385824;
  }
  article:not(.selected) {
    display: none;
  }
}
`;
