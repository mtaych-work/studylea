function create() {
    return {};
}

function put(hashTable, key, value) {
    hashTable[key] = value;
    return hashTable;
}

function get(hashTable, key) {
    return hashTable[key];
}

function has(hashTable, key) {
    return hashTable.hasOwnProperty(key);
}

function remove(hashTable, key) {
    if (has(hashTable, key)) {
        delete hashTable[key];
        return true;
    }
    return false;
}
