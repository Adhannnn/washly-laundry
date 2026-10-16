# Node.js 20 Alpine - Super lightweight and secure
FROM node:20-alpine

WORKDIR /app

# Install dependencies first for Docker layer caching
COPY package*.json ./
RUN npm install --omit=dev

# Copy application source code
COPY . .

# Expose Express port
EXPOSE 5000

# Start server
CMD ["node", "index.js"]
