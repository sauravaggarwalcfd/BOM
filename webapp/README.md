# Dyeing BOM Manager

A web application for managing Dyeing Bill of Materials (BOM) for Confidence Clothing. Built with **FastAPI** (Python) backend and **React** frontend, using **Google Sheets** as the database.

## Features

- **Create/Edit BOMs**: Full BOM entry with color combos and fabric lines
- **View BOMs**: Detailed view with print support
- **Unallocated Pool**: Track BOMs pending allocation
- **Allocation**: Assign BOMs to Dyeing Plans
- **Plans Management**: View and manage allocated plans
- **4 Themes**: Dark, Light, Midnight Blue, Forest
- **Customizable**: Font size, border radius, accent colors

## Prerequisites

- **Python 3.8+** - [Download](https://www.python.org/downloads/)
- **Node.js 18+** - [Download](https://nodejs.org/)
- **Google Service Account** with Sheets API access

## Quick Start

### 1. Set Up Google Sheets API

1. Go to [Google Cloud Console](https://console.cloud.google.com/)
2. Create a new project (or select existing)
3. Enable the **Google Sheets API**
4. Create a **Service Account**:
   - Go to "APIs & Services" > "Credentials"
   - Click "Create Credentials" > "Service Account"
   - Fill in the details and create
5. Create a key for the service account:
   - Click on the service account
   - Go to "Keys" tab
   - Add Key > Create new key > JSON
   - Download the JSON file
6. Rename the downloaded file to `credentials.json`
7. Place it in the `backend/` folder

### 2. Share Your Spreadsheet

1. Open your Google Spreadsheet
2. Click "Share" button
3. Add the service account email (found in credentials.json as `client_email`)
4. Give it "Editor" access

### 3. Configure the Application

1. Copy `backend/.env.example` to `backend/.env`
2. Edit `backend/.env`:
   ```
   SPREADSHEET_ID=your_spreadsheet_id_here
   GOOGLE_CREDENTIALS_PATH=credentials.json
   ```

   The Spreadsheet ID is in the URL:
   `https://docs.google.com/spreadsheets/d/SPREADSHEET_ID/edit`

### 4. Run the Application

**Windows:**
```batch
start.bat
```

**Manual Start:**

Terminal 1 (Backend):
```bash
cd backend
python -m venv venv
venv\Scripts\activate  # Windows
# source venv/bin/activate  # Mac/Linux
pip install -r requirements.txt
python -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

Terminal 2 (Frontend):
```bash
cd frontend
npm install
npm run dev
```

### 5. Access the Application

- **Frontend**: http://localhost:5173
- **API Docs**: http://127.0.0.1:8000/docs

## Project Structure

```
webapp/
├── backend/
│   ├── app/
│   │   ├── __init__.py
│   │   ├── config.py         # Configuration settings
│   │   ├── main.py            # FastAPI application
│   │   ├── models.py          # Pydantic models
│   │   └── sheets_service.py  # Google Sheets integration
│   ├── requirements.txt
│   ├── .env.example
│   └── credentials.json       # Your Google credentials (add this)
├── frontend/
│   ├── src/
│   │   ├── App.jsx            # Main React component
│   │   ├── api.js             # API service layer
│   │   ├── main.jsx           # Entry point
│   │   └── styles/
│   │       └── index.css      # All styles with themes
│   ├── index.html
│   ├── package.json
│   └── vite.config.js
├── start.bat                   # Windows startup script
└── README.md
```

## API Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/health` | Health check |
| GET | `/api/master-data` | Load all master data |
| GET | `/api/fabrics` | Get fabric qualities |
| GET | `/api/articles/{sheet}/bom` | Load article BOM |
| POST | `/api/articles` | Create new article |
| GET | `/api/bom` | List BOMs (with filters) |
| GET | `/api/bom/{uid}` | Get BOM by UID |
| POST | `/api/bom` | Save BOM |
| POST | `/api/bom/import` | Auto-import existing BOMs |
| POST | `/api/allocate` | Allocate BOMs to plan |
| POST | `/api/unallocate` | Unallocate BOMs |
| GET | `/api/plans` | Get all dyeing plans |

## Troubleshooting

### "Google Sheets not configured"
- Ensure `credentials.json` exists in `backend/` folder
- Check that `GOOGLE_CREDENTIALS_PATH` in `.env` points to the correct file

### "Spreadsheet not found"
- Verify the `SPREADSHEET_ID` in `.env` is correct
- Ensure the service account has access to the spreadsheet

### "Module not found" errors
- Run `pip install -r requirements.txt` in backend folder
- Run `npm install` in frontend folder

### CORS errors
- The frontend proxy is configured in `vite.config.js`
- Ensure backend is running on port 8000

## Converting from Google Apps Script

This application is a full conversion of the original Google Apps Script version. All functionality has been preserved:

- Same data structure and sheet formats
- Same BOM lifecycle (Create > Pool > Allocate > Plans)
- Same calculation formulas
- Same UI themes and styling

The only difference is that instead of running inside Google Sheets, it runs as a standalone web application.

## License

Internal use only - Confidence Clothing
