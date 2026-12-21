function mergeSort(arr) {
    const s = stack();
    push(s, { start: 0, end: arr.length - 1, phase: 'split' });
    while (length(s) > 0) {
        const state = pop(s);
        const phase = state.phase;
        const start = state.start;
        const end = state.end;
 
        if (start >= end) continue;
        const mid = Math.floor((start + end) / 2);
        if (phase === 'merge') {
            merge(arr, start, mid, end);
        } else if (phase === 'split') {
            push(s, { start: start, end: end, phase: 'merge' });
            push(s, { start: mid + 1, end: end, phase: 'split' });
            push(s, { start: start, end: mid, phase: 'split' });
        }
    }
    return arr;
}
 
function merge(arr, start, mid, end) {
    const result = [];
    let i = start;
    let j = mid + 1;
    while (i < mid + 1 && j < end + 1) {
        if (arr[i] <= arr[j]) {
            result.push(arr[i]);
            i = i + 1;
        } else {
            result.push(arr[j]);
            j = j + 1;
        }
    }
    while (i < mid + 1) {
        result.push(arr[i]);
        i = i + 1;
    }
    while (j < end + 1) {
        result.push(arr[j]);
        j = j + 1;
    }
 
    for (let k = 0; k < result.length; k++) {
        arr[start + k] = result[k];
    }
}