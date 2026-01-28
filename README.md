# GymPro - Gym Management System

GymPro is a comprehensive web-based application designed to streamline the management of gym memberships, packages, billing, and administrative tasks. Built with Vanilla JavaScript and Firebase, it offers a responsive Single Page Application (SPA) experience for both administrators and gym members.

## Features

### 👑 Admin Dashboard
*   **Dashboard Overview:** Real-time statistics on total members, active/expired memberships, and monthly revenue.
*   **Member Management:**
    *   Register new members with personal details, emergency contacts, and medical notes.
    *   View, search, and filter member lists.
    *   Edit member details and manage membership status.
    *   Renew memberships with flexible duration options (1, 3, 6, 12 months).
    *   Delete members.
    *   Export member data to CSV.
*   **Package Management:**
    *   Create and customize membership packages.
    *   Set pricing tiers for different durations.
    *   List features for each package.
*   **Billing & Finance:**
    *   Generate bills for memberships.
    *   Track payment status.

### 👤 Member Portal
*   **User Dashboard:** View personal profile and current plan details.
*   **Billing History:** Check payment history and bill status.
*   **Plan Information:** View available plan upgrades and pricing.

### 🛠 Technical Features
*   **Role-Based Authentication:** Secure login for Admins and Members.
*   **SPA Routing:** Seamless navigation without page reloads.
*   **Data Persistence:** Uses Firebase Firestore for real-time data storage.
*   **Responsive Design:** Mobile-friendly interface with toggleable menus.
*   **Toast Notifications:** Real-time feedback for user actions.
*   **Auto-Save:** Form data is locally cached to prevent data loss.

## Technologies Used

*   **Frontend:** HTML5, CSS3, JavaScript (ES6+)
*   **Backend/Database:** Firebase (Firestore)
*   **Authentication:** Firebase Auth (with demo credentials for testing)

## Getting Started

### Prerequisites
*   A modern web browser (Chrome, Firefox, Edge).
*   An active internet connection (required for Firebase connectivity).

### Installation

1.  **Clone the repository:**
    ```bash
    git clone <repository-url>
    ```

2.  **Navigate to the project directory:**
    ```bash
    cd GYM-management-system
    ```

3.  **Firebase Configuration:**
    *   The project comes with a placeholder Firebase configuration in `script.js`.
    *   To use your own database, create a project at Firebase Console.
    *   Create a Firestore database and enable Authentication.
    *   Replace the `firebaseConfig` object in `script.js` with your own credentials:
        ```javascript
        const firebaseConfig = {
          apiKey: "YOUR_API_KEY",
          authDomain: "YOUR_PROJECT_ID.firebaseapp.com",
          projectId: "YOUR_PROJECT_ID",
          storageBucket: "YOUR_PROJECT_ID.appspot.com",
          messagingSenderId: "YOUR_SENDER_ID",
          appId: "YOUR_APP_ID"
        };
        ```

4.  **Run the Application:**
    *   Open `index.html` in your browser.
    *   For the best experience, use a local development server (e.g., Live Server in VS Code).

## Usage

### Default Demo Credentials

The application includes hardcoded demo credentials for testing purposes:

**Admin Login:**
*   **Email:** `admin@gym.com`
*   **Password:** `123456789`
*   **Role Selection:** Ensure "Admin" is selected.

### Keyboard Shortcuts
*   `Ctrl/Cmd + K`: Open Search
*   `Escape`: Close Mobile Menu

