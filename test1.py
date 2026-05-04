def add_kernel(x_ptr, y_ptr, n):
    pid = 0
    x = 3.14
    y = 1.5e-3
    result = x + y
    name = "triton"
    flag = True
    if flag:
        n += 1
    for i in range(0, 10):
        n *= 2
    return result
