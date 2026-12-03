package com.hospital;

import com.hospital.store.HospitalDataStore;
import com.hospital.util.JsonUtil;
import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;

import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.util.*;
import java.util.concurrent.Executors;

/**
 * Embedded Java HTTP Server serving the Hospital Management System web frontend and REST APIs.
 */
public class HospitalServer {

    private static final int DEFAULT_PORT = 8080;
    private final HospitalDataStore store;
    private final Path webRoot;
    private final HashMap<String, Map<String, String>> users = new HashMap<>();

    public HospitalServer(Path rootDir) {
        this.store = new HospitalDataStore(rootDir.resolve("data").resolve("hospital_db.json"));
        this.webRoot = rootDir.resolve("web");
        initUsers();
    }

    private void initUsers() {
        users.put("admin", Map.of("password", "admin123", "name", "Dr. Evelyn Harper", "role", "Hospital Administrator"));
        users.put("doctor", Map.of("password", "doc123", "name", "Dr. Maya Lin", "role", "Senior Physician"));
        users.put("staff", Map.of("password", "staff123", "name", "Liam O'Connor", "role", "Front Desk Coordinator"));
    }

    public void start(int port) throws IOException {
        HttpServer server = HttpServer.create(new InetSocketAddress(port), 0);
        server.createContext("/api/", this::handleApi);
        server.createContext("/", this::handleStatic);
        server.setExecutor(Executors.newFixedThreadPool(8));
        server.start();
        System.out.println("Hospital Management System running at http://localhost:" + port);
    }

    private void handleApi(HttpExchange ex) throws IOException {
        if ("OPTIONS".equalsIgnoreCase(ex.getRequestMethod())) {
            addCors(ex);
            ex.sendResponseHeaders(204, -1);
            return;
        }

        String path = ex.getRequestURI().getPath();
        String method = ex.getRequestMethod().toUpperCase(Locale.ROOT);

        try {
            if (path.equals("/api/login") && method.equals("POST")) {
                handleLogin(ex);
            } else if (path.equals("/api/patients")) {
                if (method.equals("GET")) sendJson(ex, 200, store.getAllPatients());
                else if (method.equals("POST")) sendJson(ex, 201, store.addPatient(readBody(ex)));
                else sendError(ex, 405, "Method not allowed");
            } else if (path.startsWith("/api/patients/")) {
                String id = extractId(path, "/api/patients/");
                if (method.equals("PUT")) sendJson(ex, 200, store.updatePatient(id, readBody(ex)));
                else if (method.equals("DELETE")) {
                    store.deletePatient(id);
                    sendJson(ex, 200, Map.of("deleted", id));
                } else sendError(ex, 405, "Method not allowed");
            } else if (path.equals("/api/doctors")) {
                if (method.equals("GET")) sendJson(ex, 200, store.getAllDoctors());
                else if (method.equals("POST")) sendJson(ex, 201, store.addDoctor(readBody(ex)));
                else sendError(ex, 405, "Method not allowed");
            } else if (path.startsWith("/api/doctors/")) {
                String id = extractId(path, "/api/doctors/");
                if (method.equals("PUT")) sendJson(ex, 200, store.updateDoctor(id, readBody(ex)));
                else if (method.equals("DELETE")) {
                    store.deleteDoctor(id);
                    sendJson(ex, 200, Map.of("deleted", id));
                } else sendError(ex, 405, "Method not allowed");
            } else if (path.equals("/api/appointments")) {
                if (method.equals("GET")) sendJson(ex, 200, store.getAllAppointments());
                else if (method.equals("POST")) sendJson(ex, 201, store.bookAppointment(readBody(ex)));
                else sendError(ex, 405, "Method not allowed");
            } else if (path.startsWith("/api/appointments/") && path.endsWith("/cancel") && method.equals("POST")) {
                String id = path.substring("/api/appointments/".length(), path.length() - "/cancel".length());
                sendJson(ex, 200, store.cancelAppointment(id));
            } else if (path.equals("/api/records")) {
                if (method.equals("GET")) sendJson(ex, 200, store.getAllRecords());
                else if (method.equals("POST")) sendJson(ex, 201, store.addRecord(readBody(ex)));
                else sendError(ex, 405, "Method not allowed");
            } else if (path.startsWith("/api/records/")) {
                String id = extractId(path, "/api/records/");
                if (method.equals("PUT")) sendJson(ex, 200, store.updateRecord(id, readBody(ex)));
                else if (method.equals("DELETE")) {
                    store.deleteRecord(id);
                    sendJson(ex, 200, Map.of("deleted", id));
                } else sendError(ex, 405, "Method not allowed");
            } else if (path.equals("/api/bills")) {
                if (method.equals("GET")) sendJson(ex, 200, store.getAllBills());
                else if (method.equals("POST")) sendJson(ex, 201, store.generateBill(readBody(ex)));
                else sendError(ex, 405, "Method not allowed");
            } else if (path.startsWith("/api/bills/") && path.endsWith("/pay") && method.equals("PUT")) {
                String id = path.substring("/api/bills/".length(), path.length() - "/pay".length());
                sendJson(ex, 200, store.updateBillPayment(id, readBody(ex)));
            } else if (path.equals("/api/reports") && method.equals("GET")) {
                sendJson(ex, 200, store.getReports());
            } else if (path.equals("/api/collections") && method.equals("GET")) {
                sendJson(ex, 200, store.getCollectionsSnapshot());
            } else if (path.equals("/api/database/save") && method.equals("POST")) {
                Map<String, Object> body = readBody(ex);
                String reason = JsonUtil.str(body, "reason");
                sendJson(ex, 200, store.saveToDisk(reason.isEmpty() ? "Manual Update Database" : reason));
            } else if (path.equals("/api/database/import") && method.equals("POST")) {
                sendJson(ex, 200, store.importSnapshot(readBody(ex)));
            } else {
                sendError(ex, 404, "API endpoint not found: " + path);
            }
        } catch (IllegalArgumentException e) {
            sendError(ex, 400, e.getMessage());
        } catch (IllegalStateException e) {
            sendError(ex, 409, e.getMessage());
        } catch (NoSuchElementException e) {
            sendError(ex, 404, e.getMessage());
        } catch (Exception e) {
            e.printStackTrace();
            sendError(ex, 500, "Internal server error: " + e.getMessage());
        }
    }

    private void handleLogin(HttpExchange ex) throws IOException {
        Map<String, Object> body = readBody(ex);
        String username = JsonUtil.str(body, "username").toLowerCase(Locale.ROOT);
        String password = JsonUtil.str(body, "password");

        Map<String, String> user = users.get(username);
        if (user == null || !user.get("password").equals(password)) {
            sendError(ex, 401, "Invalid username or password. Try admin / admin123.");
            return;
        }
        Map<String, Object> resp = new LinkedHashMap<>();
        resp.put("authenticated", true);
        resp.put("username", username);
        resp.put("name", user.get("name"));
        resp.put("role", user.get("role"));
        sendJson(ex, 200, resp);
    }

    private void handleStatic(HttpExchange ex) throws IOException {
        String reqPath = ex.getRequestURI().getPath();
        if (reqPath.equals("/") || reqPath.isEmpty()) reqPath = "/index.html";

        Path target = webRoot.resolve(reqPath.substring(1)).normalize();
        if (!target.startsWith(webRoot) || !Files.exists(target) || Files.isDirectory(target)) {
            target = webRoot.resolve("index.html");
        }

        byte[] bytes = Files.readAllBytes(target);
        ex.getResponseHeaders().set("Content-Type", contentType(target.toString()));
        ex.sendResponseHeaders(200, bytes.length);
        try (OutputStream os = ex.getResponseBody()) {
            os.write(bytes);
        }
    }

    private String contentType(String filename) {
        if (filename.endsWith(".html")) return "text/html; charset=UTF-8";
        if (filename.endsWith(".css")) return "text/css; charset=UTF-8";
        if (filename.endsWith(".js")) return "application/javascript; charset=UTF-8";
        if (filename.endsWith(".json")) return "application/json; charset=UTF-8";
        if (filename.endsWith(".svg")) return "image/svg+xml";
        return "application/octet-stream";
    }

    private Map<String, Object> readBody(HttpExchange ex) throws IOException {
        try (InputStream is = ex.getRequestBody()) {
            String raw = new String(is.readAllBytes(), StandardCharsets.UTF_8);
            if (raw.isBlank()) return new LinkedHashMap<>();
            return JsonUtil.parseObject(raw);
        }
    }

    private String extractId(String path, String prefix) {
        return path.substring(prefix.length()).replaceAll("/+$", "");
    }

    private void addCors(HttpExchange ex) {
        ex.getResponseHeaders().set("Access-Control-Allow-Origin", "*");
        ex.getResponseHeaders().set("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS");
        ex.getResponseHeaders().set("Access-Control-Allow-Headers", "Content-Type");
    }

    private void sendJson(HttpExchange ex, int status, Object payload) throws IOException {
        addCors(ex);
        byte[] bytes = JsonUtil.toJson(payload).getBytes(StandardCharsets.UTF_8);
        ex.getResponseHeaders().set("Content-Type", "application/json; charset=UTF-8");
        ex.sendResponseHeaders(status, bytes.length);
        try (OutputStream os = ex.getResponseBody()) {
            os.write(bytes);
        }
    }

    private void sendError(HttpExchange ex, int status, String message) throws IOException {
        sendJson(ex, status, Map.of("error", message));
    }

    public static void main(String[] args) throws IOException {
        int port = DEFAULT_PORT;
        if (args.length > 0) {
            try { port = Integer.parseInt(args[0]); } catch (NumberFormatException ignored) {}
        }
        Path root = Paths.get("").toAbsolutePath();
        new HospitalServer(root).start(port);
    }
}
