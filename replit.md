# Team Chat Application with AI Integration

## Overview
This is a real-time team chat application built with React and Express, designed for modern team communication. Its primary purpose is to facilitate seamless internal communication and integrate advanced AI capabilities for enhanced productivity and creativity. Key capabilities include real-time messaging, comprehensive file sharing, and AI-powered image generation and editing directly through chat commands. The application aims to provide a unified platform where team members can collaborate efficiently and leverage AI for assistance and automation in a user-friendly interface. The business vision is to revolutionize team collaboration by embedding intelligent AI assistance directly into daily workflows, offering significant market potential in productivity tools and aiming to become a leading platform for AI-augmented team communication.

## User Preferences
Preferred communication style: Simple, everyday language (Russian).

## System Architecture

### Frontend
- **Framework**: React with TypeScript.
- **Build Tool**: Vite.
- **Routing**: Wouter.
- **State Management**: TanStack Query for server state, local React state for UI, and WebSocket for real-time updates.
- **UI Components**: shadcn/ui (Radix UI based) with Tailwind CSS for utility-first responsive design.
- **UI/UX Design**: Component-based architecture with reusable chat components (Sidebar, MessageList, MessageInput). Features include drag-and-drop file upload, inline media display, responsive mobile-first layout with a cyberpunk theme, and expanded message container widths for readability. Image generation and editing are integrated via natural language commands.

### Backend
- **Server**: Express.js with RESTful API, modular routes, and middleware for logging and error handling.
- **Real-time Communication**: WebSocket support for live messaging, auto-reconnection, and user presence.
- **Database**: PostgreSQL with Drizzle ORM for type-safe interactions, robust schema for users and messages with file attachments, automatic storage selection, and Drizzle migrations.
- **File Handling**: Multer middleware for robust file upload handling.

### AI Integration
- **Smart Image Generation**: "Art Workshop" system enables AI to generate images based on conversation context (e.g., "эскиз", "изображение") after implicitly "promising" them.
- **Sales Assistant Functionality**:
    - **Client Management**: Tools for adding, editing, and deleting client records with statuses and categorization.
    - **VK Integration**: Importing contacts and messages from VK, profile analysis, and automatic lead creation.
    - **AI-Powered Communication Suggestions**: Context-aware message suggestions for wholesale managers with multiple communication styles (Business, Friendly, Sales) based on conversation analysis and client profiles.
    - **VK Community Analysis**: Analysis of user subscriptions, competitor identification, market gap analysis, and price comparison within VK communities.
    - **Commercial Proposal Generation**: AI-analyzed, personalized proposals with cost calculation and marketing materials.
    - **AI Sales Assistant**: Provides sales consultations, market analysis, negotiation strategies, and automates reporting.
    - **Web Research**: Automated data collection on companies, competitor analysis, market monitoring, and data verification.
    - **Analytics & Reporting**: Knowledge base, interaction history, and performance tracking.

## External Dependencies

### Core Technologies
- **Neon Database**: Serverless PostgreSQL.
- **Qwen3-235B-A22B**: Flagship MoE AI model.
- **Google Gemini 2.0 Flash**: Advanced multimodal AI model for intelligent image generation.

### UI Libraries
- **Radix UI**: Unstyled components for accessibility.
- **Lucide React**: Icon library.
- **Embla Carousel**: Touch-friendly carousel component.

### Development & Runtime
- **ESBuild**: Fast JavaScript bundler.
- **TypeScript**: For static type checking.
- **PostCSS**: CSS processing.
- **React Hook Form**: Form validation.
- **Date-fns**: Date utility library.
- **Zod**: Runtime type validation.
- **Class Variance Authority**: For creating component variants.
- **WebSocket (ws)**: Server-side WebSocket implementation.
- **Connect-pg-simple**: PostgreSQL session store for Express.