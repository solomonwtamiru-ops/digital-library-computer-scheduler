package edu.sit.aegislab.service;

import edu.sit.aegislab.exception.InvalidSitIdException;
import edu.sit.aegislab.exception.UnauthorizedActionException;
import edu.sit.aegislab.model.User;
import edu.sit.aegislab.model.UserRole;
import edu.sit.aegislab.repository.FileDataStore;
import java.time.Instant;
import java.util.Optional;

/**
 * Handles basic first-time registration and login against FileDataStore (`HashMap<String, User>`),
 * returning polymorphic User subtype instances (Student, Faculty, Librarian, Guest).
 */
public class AuthService {

    private final FileDataStore store;

    public AuthService(FileDataStore store) {
        this.store = store;
    }

    /**
     * Registers a new first-time user account with zero password complexity rules.
     *
     * @param fullName user's full name
     * @param rawSitId SIT ID / username (normalized uppercase)
     * @param rawRole requested role ("student", "faculty", "coordinator"/"librarian")
     * @param password any non-empty password
     * @return created polymorphic User subclass
     * @throws InvalidSitIdException if fields are empty or the ID is already registered
     */
    public User register(String fullName, String rawSitId, String rawRole, String password)
        throws InvalidSitIdException {
        String cleanName = fullName == null ? "" : fullName.trim();
        String normalizedId = rawSitId == null ? "" : rawSitId.trim().toUpperCase();
        String rawPass = password == null ? "" : password;

        if (cleanName.isEmpty()) {
            throw new InvalidSitIdException("Full Name is required.");
        }
        if (normalizedId.isEmpty()) {
            throw new InvalidSitIdException("SIT ID / Username is required.");
        }
        if (rawPass.trim().isEmpty()) {
            throw new InvalidSitIdException("Password is required.");
        }

        if (store.findUserById(normalizedId).isPresent()) {
            throw new InvalidSitIdException(
                "This SIT ID is already registered. Please switch to Log In.",
                "ALREADY_EXISTS"
            );
        }

        UserRole resolvedRole = (rawRole != null && !rawRole.isBlank())
            ? UserRole.fromString(rawRole)
            : UserRole.detectFromId(normalizedId);
        if (resolvedRole == UserRole.GUEST) {
            resolvedRole = UserRole.detectFromId(normalizedId);
        }

        User created = User.createByRole(
            normalizedId,
            cleanName,
            rawPass,
            resolvedRole,
            Instant.now().toString()
        );
        return store.saveUser(created);
    }

    /**
     * Authenticates a registered user in O(1) via HashMap lookup (no cooldown, no MFA).
     *
     * @param rawSitId SIT ID / username
     * @param password raw password
     * @return authenticated polymorphic User subclass
     * @throws InvalidSitIdException if empty or unregistered
     * @throws UnauthorizedActionException if password mismatches
     */
    public User login(String rawSitId, String password)
        throws InvalidSitIdException, UnauthorizedActionException {
        String normalizedId = rawSitId == null ? "" : rawSitId.trim().toUpperCase();
        String rawPass = password == null ? "" : password;

        if (normalizedId.isEmpty()) {
            throw new InvalidSitIdException("Please enter your SIT ID / Username.", "EMPTY_ID");
        }
        if (rawPass.trim().isEmpty()) {
            throw new InvalidSitIdException("Please enter your password.", "EMPTY_PASSWORD");
        }

        Optional<User> found = store.findUserById(normalizedId);
        if (found.isEmpty()) {
            throw new InvalidSitIdException(
                "No account found for this SIT ID. Please register first.",
                "NOT_FOUND"
            );
        }

        User user = found.get();
        if (!user.getPassword().equals(rawPass)) {
            throw new UnauthorizedActionException(
                "Incorrect password. Please try again.",
                "WRONG_PASSWORD"
            );
        }
        return user;
    }

    /**
     * Resolves a polymorphic User actor for RBAC checks on booking and maintenance endpoints.
     */
    public User resolveActor(String rawActorId, String rawRole) {
        String normalizedId = rawActorId == null ? "" : rawActorId.trim().toUpperCase();
        Optional<User> stored = store.findUserById(normalizedId);
        if (stored.isPresent()) {
            return stored.get();
        }
        UserRole role = (rawRole != null && !rawRole.isBlank())
            ? UserRole.fromString(rawRole)
            : UserRole.detectFromId(normalizedId);
        return User.createByRole(normalizedId, normalizedId, "", role, "");
    }
}
