<div align="center">

<img src="images/bloodaxis-logo.png" alt="BLOODAXIS Logo" width="520"/>

### 🩸 Connect &nbsp;•&nbsp; Donate &nbsp;•&nbsp; Save Lives

**A National Blood Connectivity Platform of Bangladesh**

<img src="https://img.shields.io/badge/Next.js-000000?style=for-the-badge&logo=nextdotjs&logoColor=white" alt="Next.js"/>
<img src="https://img.shields.io/badge/Go-00ADD8?style=for-the-badge&logo=go&logoColor=white" alt="Go"/>
<img src="https://img.shields.io/badge/PostgreSQL-316192?style=for-the-badge&logo=postgresql&logoColor=white" alt="PostgreSQL"/>
<img src="https://img.shields.io/badge/PostGIS-336791?style=for-the-badge&logo=postgresql&logoColor=white" alt="PostGIS"/>

</div>

---

## 📖 About the Project

**BLOODAXIS** is a full-stack blood donor and request coordination platform built for Bangladesh. It connects people who urgently need blood with willing donors, blood banks and organizations near them — quickly, safely and in their own language. The platform is **Bangla-first with full English support**, so anyone can find help in the moment it matters most: because in a blood emergency, every minute counts.

---

## 🎓 Course Information

<div align="center">

<img src="images/eastern-university-logo.png" alt="Eastern University Logo" width="240"/>

</div>

| | |
|---|---|
| **Course** | Software Engineering Laboratory |
| **University** | Eastern University, Dhaka, Bangladesh |
| **Course Instructor** | **Nishat Tasnim Sithy** — Lecturer, Department of Computer Science and Engineering |

---

## 👥 Our Team

| Name | Student ID | Contribution | GitHub |
|---|---|---|---|
| **Rezwan Hossain Prince** *(Team Leader)* | 241400067 | Frontend Development | [@rzprince](https://github.com/rzprince) |
| **Nabil Hassan Mahin** | 223400019 | Backend Development (API & Authentication) | [@nabil-hasan19](https://github.com/nabil-hasan19) |
| **Md. Khairul Islam Joy** | 262400113 | Database Design & Management | [@Khairul113](https://github.com/Khairul113) |

---

## ✨ Key Features

- 🔍 **Donor Search** — find available donors by blood group and area across all 8 divisions and 64 districts of Bangladesh
- 🆘 **Blood Requests** — post an urgent request and get matched with suitable donors and facilities
- 🎯 **Smart Matching** — requests are matched by exact blood group, location and donor reliability
- 🗺️ **Live Map** — see donor availability on a real satellite map, shown by area to protect privacy
- 🏥 **Organizations & Facilities** — blood banks and organizations manage their inventory and respond to requests
- 🔔 **Notifications** — stay updated on request responses and important activity
- 🛡️ **Secure Accounts** — JWT authentication with refresh-token rotation, rate limiting and role-based access (Member, Organization Staff, Admin)
- 🌐 **Bangla & English** — complete bilingual interface, Bangla by default

---

## 🛠️ Technology Stack

| Layer | Technology |
|---|---|
| **Frontend** | Next.js, React, JavaScript, CSS, Leaflet (maps) |
| **Backend** | Go (REST API, modular monolith), JWT authentication |
| **Database** | PostgreSQL with PostGIS, SQL migrations |

## 📂 Project Structure

```
BLOODAXIS/
├── frontend/     # Next.js web application (Prince)
├── backend/      # Go REST API server (Nabil Hassan Mahin)
└── database/     # PostgreSQL schema and migrations (Md. Khairul Islam Joy)
```

---

## 🚀 Running Locally

**Frontend**
```bash
cd frontend
npm install
npm run dev
```

**Backend** *(requires a PostgreSQL database; schema migrations apply automatically on startup)*
```bash
cd backend
go run ./cmd/server
```

---

<div align="center">

**BLOODAXIS** — *because every drop connects a life.* 🩸

Software Engineering Laboratory · Eastern University

</div>
