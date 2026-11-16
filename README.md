![UIT](https://img.shields.io/badge/from-UIT%20VNUHCM-blue?style=for-the-badge&link=https%3A%2F%2Fwww.uit.edu.vn%2F)

# 🍳 SmartBếp

**"Smart Fridge Management – Eat Well, Waste Less"**

## 1. Problem Statement & Product Vision

Every day, millions of families and students face the recurring dilemma of "What to eat today?" while completely forgetting the ingredients buried deep in their refrigerators. Consequently, a massive amount of expired food is thrown away, causing financial loss and negative environmental impacts.

**SmartBếp** is a comprehensive kitchen assistant built as a Progressive Web App (PWA). More than just a simple digital notepad, it is an intelligent system that analyzes your current ingredient inventory to make optimal consumption decisions: recommending recipes based on available ingredients and prioritizing the "rescue" of foods that are about to expire.

---

## 2. Core Feature Architecture

This foundational logic ensures the application completely and accurately solves the real-world problem before integrating advanced predictive technologies.

- **Flexible Inventory Management System:**
  - Allows users to digitize their entire fridge. Each ingredient is managed via a detailed data structure: _Name, Category (Meat, Vegetables, Spices...), Quantity, Unit, and Expiration Date_.
  - Features visual alerts (red/yellow warnings) for foods with only 1-3 days of shelf life remaining.
- **Smart Ingredient Matching:**
  - Instead of storing lengthy cooking articles, the system analyzes the **ingredient lists** of various recipes.
  - The algorithm scans the user's available inventory and calculates a Match Percentage to suggest dishes that can be cooked immediately without a grocery run.
- **Anti-Waste Ranking Mechanism:**
  - The "heart" of SmartBếp. The suggested recipe list is governed by a weight function: recipes utilizing _soon-to-expire_ ingredients receive bonus priority points, pushing them to the top of the recommendation list.
- **Dynamic Portion Calculator:**
  - Automatically recalculates the required ingredient quantities based on the number of servings (people eating), helping users accurately control the amount of food taken out of the fridge.

---

## 3. Advanced Scientific & Technological Expansion

To elevate the product from a standard management app to a true AI Agent, SmartBếp is architected to integrate intelligent models in upcoming development phases:

### 3.1. Natural Language Processing (NLP)

- **Named Entity Recognition (NER):** Vietnamese users often input data informally. The NLP model will analyze free-text sentences like _"tủ còn 2 củ cà rốt, mớ rau muống và nửa ký ba chỉ"_ (the fridge has 2 carrots, a bunch of water spinach, and half a kilo of pork belly) to extract structured `Key-Value` pairs.
- **Local Dialect Standardization:** Automatically converts colloquial and regional measurement units (lạng, mớ, củ, quả) into a single standard metric (grams, ml, pieces) for accurate algorithmic calculation.

### 3.2. Computer Vision

- **Object Detection:** Integrates lightweight object detection models (e.g., YOLOv8) directly into the browser. Users simply pan their phone camera over the kitchen counter or inside the fridge, and the system will automatically bound, classify, and update 15-20 common types of vegetables and meats into the inventory without typing.

### 3.3. Machine Learning & Optimization

- **Vector Space Model for Recipe Suggestion:** Transforms the entire recipe ingredient list and fridge status into vector spaces. Uses Cosine Similarity to find recipes with similar "flavor profiles" or ingredient structures, allowing for automated substitute suggestions (e.g., if beef is out of stock, suggest pork for specific dishes).
- **Simulation Model:** Builds quantitative models to prove the app's effectiveness. The system simulates a family's 30-day food consumption lifecycle to measure and demonstrate that SmartBếp's algorithm reduces food waste by up to 35%.

---

## 4. Front-end & PWA Implementation

SmartBếp strictly adheres to **Progressive Web App** standards, delivering a native app experience without demanding complex installation resources:

- **Development Environment:** Built with pure HTML, CSS, and Vanilla JavaScript, combined with a local data structure (`data.json`).
- **Service Worker:** Acts as a proxy to cache the entire UI and ingredient database, allowing the app to launch and users to check their fridge inventory even when offline.
- **Web App Manifest:** Fully configured with icons, theme colors, and standalone display mode. This allows judges and users to directly "Install" the app to their iOS/Android home screens via a single URL.

---

## 5. Development Team

- Nguyễn Thị Phương Trang - [Github](https://github.com/trangnguyen0458)
- Lê Trần Thảo My - [Github](https://github.com/Mie-UIT)
- Trần Diễm Quỳnh - [Github](http://github.com/dquynh123)
- Cao Thị Thanh Trúc - [Github](https://github.com/ttruc1521)
- Đỗ Thụy Bảo Trâm - [Github](https://github.com/rraa00)
