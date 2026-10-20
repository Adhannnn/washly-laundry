# Stage 1: Build static Go binary
FROM golang:1.24-alpine AS builder

WORKDIR /build

RUN apk add --no-cache git ca-certificates tzdata

COPY go.mod go.sum ./
RUN go mod download

COPY . .
RUN CGO_ENABLED=0 GOOS=linux go build -ldflags="-s -w" -o /build/washly-api ./cmd/api

# Stage 2: Minimal runtime image (~15MB)
FROM alpine:3.21

RUN apk --no-cache add ca-certificates tzdata \
    && addgroup -S appgroup && adduser -S appuser -G appgroup

WORKDIR /app
COPY --from=builder /build/washly-api /app/washly-api

USER appuser

EXPOSE 5000

CMD ["/app/washly-api"]
