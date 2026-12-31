package edu.sit.aegislab.repository;

import java.util.List;
import java.util.Optional;

/**
 * Generic persistence contract demonstrating CS 2010 Interfaces & Generics.
 *
 * @param <T> domain entity type
 */
public interface Repository<T> {

    /**
     * Inserts or updates an entity in the data store.
     *
     * @param item entity to persist
     * @return persisted entity
     */
    T save(T item);

    /**
     * Looks up a single entity by unique string identifier.
     *
     * @param id entity ID
     * @return Optional containing the matched entity if present
     */
    Optional<T> findById(String id);

    /**
     * Returns all stored entities.
     *
     * @return immutable or defensive copy list of entities
     */
    List<T> findAll();

    /**
     * Deletes an entity by ID.
     *
     * @param id entity ID
     * @return true if removed
     */
    boolean deleteById(String id);
}
